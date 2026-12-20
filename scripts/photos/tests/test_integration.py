"""End-to-end runs of the pipeline on the synthetic fixture (fake home near Denver), plus the CI privacy check."""
import json
import os
import subprocess
import sys
from pathlib import Path

import pytest

import photos_to_arcs as pta

HERE = Path(__file__).resolve().parent.parent
FIXTURE = HERE / "fixtures" / "sample_photos.json"
CONFIG = HERE / "fixtures" / "sample_config.toml"
NOW = "2026-12-14"


def run(out: Path, *extra: str) -> None:
    assert pta.main(["--input-json", str(FIXTURE), "--config", str(CONFIG), "--now", NOW, "--out", str(out), *extra]) in (0, None)


def privacy_check(out: Path) -> subprocess.CompletedProcess:
    env = {k: v for k, v in os.environ.items() if k != "PHOTO_PRIVACY_TOML"}
    return subprocess.run([sys.executable, str(HERE / "privacy_check.py"), "--dir", str(out), "--config", str(CONFIG)],
                          capture_output=True, text=True, env=env)


def test_writes_one_file_per_year_and_an_index(tmp_path):
    run(tmp_path)
    index = json.loads((tmp_path / "index.json").read_text())
    assert sorted(index["years"]) == ["2019", "2023", "2025"]  # 2026 is still inside the 90-day buffer
    for year, meta in index["years"].items():
        body = json.loads((tmp_path / meta["file"]).read_text())
        assert body["year"] == int(year)
        assert len(body["arcs"]) == meta["arcs"] and len(body["stops"]) == meta["stops"]
        assert meta["final"] is True


def test_no_published_point_is_inside_the_home_box(tmp_path):
    run(tmp_path)
    south, west, north, east = 39.60, -105.20, 39.80, -104.90
    for f in tmp_path.glob("20*.json"):
        body = json.loads(f.read_text())
        pts = [(s["lat"], s["lon"]) for s in body["stops"]]
        pts += [(a["lat1"], a["lon1"]) for a in body["arcs"]] + [(a["lat2"], a["lon2"]) for a in body["arcs"]]
        inside = [p for p in pts if south <= p[0] <= north and west <= p[1] <= east]
        assert all(p == (39.7, -105.0) for p in inside), f"{f.name}: {inside}"  # only the stand-in


def test_final_years_stay_frozen(tmp_path):
    run(tmp_path)
    before = (tmp_path / "2019.json").read_text()
    run(tmp_path, "--start-year", "2023")  # would drop 2019, but 2019 is final
    assert (tmp_path / "2019.json").read_text() == before


def test_start_year_drops_earlier_years_from_a_fresh_run(tmp_path):
    run(tmp_path, "--start-year", "2023")
    assert sorted(json.loads((tmp_path / "index.json").read_text())["years"]) == ["2023", "2025"]


def test_index_drops_years_whose_file_was_deleted(tmp_path):
    run(tmp_path)
    (tmp_path / "2019.json").unlink()
    run(tmp_path, "--start-year", "2020")
    assert "2019" not in json.loads((tmp_path / "index.json").read_text())["years"]


def test_rebuild_rewrites_a_final_year(tmp_path):
    run(tmp_path)
    (tmp_path / "2019.json").write_text("{}\n")
    run(tmp_path)
    assert (tmp_path / "2019.json").read_text() == "{}\n"  # frozen
    run(tmp_path, "--rebuild", "2019")
    assert json.loads((tmp_path / "2019.json").read_text())["year"] == 2019


def test_year_touches_only_that_year(tmp_path):
    run(tmp_path)
    for name in ("2019.json", "2023.json"):
        (tmp_path / name).write_text("{}\n")
    run(tmp_path, "--year", "2023")
    assert (tmp_path / "2019.json").read_text() == "{}\n"  # left alone
    assert json.loads((tmp_path / "2023.json").read_text())["year"] == 2023  # rewritten though final


def test_year_current_means_the_now_year(tmp_path, capsys):
    run(tmp_path)
    (tmp_path / "2025.json").write_text("{}\n")
    run(tmp_path, "--year", "current")  # 2026: everything is still inside the buffer
    assert (tmp_path / "2025.json").read_text() == "{}\n"
    assert "2026: no publishable photos" in capsys.readouterr().out


def test_year_rejects_garbage(tmp_path):
    with pytest.raises(SystemExit):
        run(tmp_path, "--year", "last")


def test_rebuild_all_rewrites_every_final_year(tmp_path):
    run(tmp_path)
    for name in ("2019.json", "2023.json"):
        (tmp_path / name).write_text("{}\n")
    run(tmp_path, "--rebuild", "all")
    assert json.loads((tmp_path / "2019.json").read_text())["year"] == 2019
    assert json.loads((tmp_path / "2023.json").read_text())["year"] == 2023


def test_privacy_check_passes_and_catches_a_leak(tmp_path):
    run(tmp_path)
    ok = privacy_check(tmp_path)
    assert ok.returncode == 0, ok.stdout + ok.stderr
    body = json.loads((tmp_path / "2019.json").read_text())
    body["stops"][0]["lat"], body["stops"][0]["lon"] = 39.7, -105.1  # inside the box, not the stand-in
    (tmp_path / "2019.json").write_text(json.dumps(body))
    bad = privacy_check(tmp_path)
    assert bad.returncode == 1


def test_output_is_coarse_days_and_one_decimal(tmp_path):
    run(tmp_path)
    for f in tmp_path.glob("20*.json"):
        body = json.loads(f.read_text())
        assert body["version"] == 2 and body["time_unit"] == "day"
        for s in body["stops"]:
            assert isinstance(s["time"], int) and 0 <= s["time"] <= 366
            assert round(s["lat"], 1) == s["lat"] and round(s["lon"], 1) == s["lon"]


def test_privacy_check_rejects_second_level_times_without_printing_coordinates(tmp_path):
    run(tmp_path)
    body = json.loads((tmp_path / "2019.json").read_text())
    body["time_unit"] = "second"
    body["stops"][0]["lat"], body["stops"][0]["lon"] = 39.7, -105.1  # inside the box, not the stand-in
    (tmp_path / "2019.json").write_text(json.dumps(body))
    bad = privacy_check(tmp_path)
    assert bad.returncode == 1
    assert "time_unit is 'second'" in bad.stdout and "inside mask" in bad.stdout
    assert "39.7" not in bad.stdout and "105.1" not in bad.stdout


def test_explain_reports_why_photos_are_kept_or_dropped(tmp_path, capsys):
    rows = json.loads(FIXTURE.read_text())
    rows[0]["camera"], rows[1]["received"], rows[2]["source"] = "iPhone 15 Pro Max", True, "WhatsApp / net.whatsapp.WhatsApp"
    place = rows[0]["place"] if isinstance(rows[0]["place"], str) else rows[0]["place"]["name"]
    f = tmp_path / "p.json"
    f.write_text(json.dumps(rows))
    head, masks = CONFIG.read_text().split("[[mask]]", 1)
    cfg = tmp_path / "c.toml"
    cfg.write_text(head + 'cameras = ["iPhone 13 Pro"]\nexclude_sources = ["WhatsApp"]\n\n[[mask]]' + masks)
    pta.main(["--input-json", str(f), "--config", str(cfg), "--now", NOW, "--explain", place.split(",")[0]])
    out = capsys.readouterr().out
    assert "camera=iPhone 15 Pro Max" in out and "dropped: camera" in out


def test_privacy_check_rejects_an_hour_of_day_at_home(tmp_path):
    head, masks = CONFIG.read_text().split("[[mask]]", 1)
    cfg = tmp_path / "c.toml"
    cfg.write_text(head + 'time_unit = "hour"\n\n[[mask]]' + masks)
    out = tmp_path / "out"
    assert pta.main(["--input-json", str(FIXTURE), "--config", str(cfg), "--now", NOW, "--out", str(out)]) == 0
    env = {k: v for k, v in os.environ.items() if k != "PHOTO_PRIVACY_TOML"}
    check = lambda: subprocess.run([sys.executable, str(HERE / "privacy_check.py"), "--dir", str(out), "--config", str(cfg)],  # noqa: E731
                                   capture_output=True, text=True, env=env)
    assert check().returncode == 0, check().stdout
    body = json.loads((out / "2019.json").read_text())
    assert body["time_unit"] == "hour"
    home = next(s for s in body["stops"] if (s["lat"], s["lon"]) == (39.7, -105.0))
    home["time"] += 7
    (out / "2019.json").write_text(json.dumps(body))
    bad = check()
    assert bad.returncode == 1 and "hour of day" in bad.stdout


def test_explain_camera_none_lists_photos_without_a_camera(capsys):
    assert pta.main(["--input-json", str(FIXTURE), "--config", str(CONFIG), "--now", NOW, "--explain", "camera:none"]) == 0
    assert "with camera 'none'" in capsys.readouterr().out


def test_explain_near_lists_photos_around_a_point(capsys):
    assert pta.main(["--input-json", str(FIXTURE), "--config", str(CONFIG), "--now", NOW, "--explain", "near:39.74,-104.99,5"]) == 0
    assert "within 5 km of that point" in capsys.readouterr().out
