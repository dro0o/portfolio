"""The CI privacy check run in-process (so it counts toward coverage), config validation and small helpers."""
import json
from pathlib import Path
from types import SimpleNamespace

import pytest

import photos_to_arcs as pta
import privacy_check as pc

HERE = Path(__file__).resolve().parent.parent
FIXTURE = HERE / "fixtures" / "sample_photos.json"
CONFIG = HERE / "fixtures" / "sample_config.toml"


@pytest.fixture
def out(tmp_path, monkeypatch):
    monkeypatch.delenv("PHOTO_PRIVACY_TOML", raising=False)
    assert pta.main(["--input-json", str(FIXTURE), "--config", str(CONFIG), "--now", "2026-12-14", "--out", str(tmp_path)]) == 0
    return tmp_path


def check(out: Path, *extra: str) -> int:
    return pc.main(["--dir", str(out), "--config", str(CONFIG), *extra])


def edit(out: Path, name: str, change) -> None:
    body = json.loads((out / name).read_text())
    change(body)
    (out / name).write_text(json.dumps(body))


def test_check_passes_on_clean_output(out, capsys):
    assert check(out) == 0
    assert "0 problem" in capsys.readouterr().out


def test_check_without_a_config_warns_and_still_checks_the_basics(out, capsys):
    assert pc.main(["--dir", str(out)]) == 0
    assert "PHOTO_PRIVACY_TOML not set" in capsys.readouterr().out


def test_check_with_nothing_published(tmp_path, capsys):
    assert check(tmp_path) == 0
    assert "no journeys published yet" in capsys.readouterr().out


@pytest.mark.parametrize("change,expect", [
    (lambda b: b["stops"][0].update(alt=1609), "altitude"),
    (lambda b: b["stops"][0].update(lat=b["stops"][0]["lat"] + 0.001234), "decimals"),
    (lambda b: b["stops"][0].update(time=1.5), "whole number"),
    (lambda b: b.update(time_unit="seconds"), "time_unit"),
    (lambda b: b["stops"].pop(), "counts disagree"),
])
def test_check_catches_problems_without_printing_coordinates(out, capsys, change, expect):
    edit(out, "2019.json", change)
    assert check(out) == 1
    text = capsys.readouterr().out
    assert expect in text
    assert "39.7" not in text and "-105" not in text  # CI logs can be public


def test_check_catches_a_missing_year_file(out):
    (out / "2019.json").unlink()
    assert check(out) == 1


@pytest.mark.parametrize("toml,why", [
    ('time_unit = "minute"\n', "time_unit"),
    ('[[rename]]\nplace = "x"\n', "rename"),
    ('[[mask]]\nname = "m"\nbox = [1, 0, 0, 1]\nstand_in = { lat = 0.5, lon = 0.5 }\n', "box"),
    ('[[mask]]\nname = "m"\npolygon = [[0, 0], [1, 1]]\nstand_in = { lat = 0.5, lon = 0.5 }\n', "polygon"),
    ('[[mask]]\nname = "m"\ncenter = [0, 0]\nradius_km = 0\nstand_in = { lat = 0.0, lon = 0.0 }\n', "radius_km"),
    ('[[mask]]\nname = "m"\ncenter = [0, 0]\nradius_km = 5\n', "stand_in"),
])
def test_config_rejects_bad_settings(tmp_path, toml, why):
    p = tmp_path / "c.toml"
    p.write_text(toml)
    with pytest.raises(SystemExit) as e:
        pta.load_config(p)
    assert why in str(e.value)


def test_config_notes_a_stand_in_outside_its_mask(tmp_path, capsys):
    p = tmp_path / "c.toml"
    p.write_text('[[mask]]\nname = "m"\ncenter = [0, 0]\nradius_km = 5\nstand_in = { lat = 1.0, lon = 1.0 }\n')
    pta.load_config(p)
    assert "outside the mask" in capsys.readouterr().err


def test_list_cameras(capsys):
    assert pta.main(["--input-json", str(FIXTURE), "--config", str(CONFIG), "--list-cameras"]) == 0
    assert "camera model" in capsys.readouterr().out


def test_place_from_photos_names():
    us = SimpleNamespace(city=["Roseville"], state_province=["California"], country=["United States"])
    abroad = SimpleNamespace(city=[], sub_administrative_area=["Mongu"], state_province=["Western"], country=["Zambia"])
    assert pta._place_from_names(us) == "Roseville, California"
    assert pta._place_from_names(abroad) == "Mongu, Zambia"
    assert pta._place_from_names(SimpleNamespace()) == ""


def test_open_library_reports_a_missing_library(tmp_path):
    with pytest.raises(SystemExit) as e:
        pta.open_library(object(), str(tmp_path / "nope.photoslibrary"))
    assert "not found" in str(e.value)
