"""End-to-end runs of the pipeline on the synthetic fixture (fake home near Denver), plus the CI privacy check."""
import json
import os
import subprocess
import sys
from pathlib import Path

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
        assert all(p == (39.74, -104.99) for p in inside), f"{f.name}: {inside}"  # only the stand-in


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


def test_privacy_check_passes_and_catches_a_leak(tmp_path):
    run(tmp_path)
    ok = privacy_check(tmp_path)
    assert ok.returncode == 0, ok.stdout + ok.stderr
    body = json.loads((tmp_path / "2019.json").read_text())
    body["stops"][0]["lat"], body["stops"][0]["lon"] = 39.70, -105.00  # inside the box, not the stand-in
    (tmp_path / "2019.json").write_text(json.dumps(body))
    bad = privacy_check(tmp_path)
    assert bad.returncode == 1
