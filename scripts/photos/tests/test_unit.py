"""Unit tests for the pure functions in photos_to_arcs.py (no Photos library needed)."""
import datetime as dt

import pytest

import photos_to_arcs as pta

UTC = dt.timezone.utc
T = lambda *a: dt.datetime(*a, tzinfo=UTC)  # noqa: E731
HOME = {"name": "home", "box": [39.60, -105.20, 39.80, -104.90],
        "stand_in": {"lat": 39.7392, "lon": -104.9903, "alt": 1609, "place": "Denver, CO"}}


def photo(when, lat, lon, **kw):
    return pta.Photo(when=when, lat=lat, lon=lon, **kw)


def test_haversine_known_distance():
    # Denver to Chicago is about 1,480 km
    assert pta.haversine_km(39.74, -104.99, 41.88, -87.63) == pytest.approx(1478, abs=15)


def test_in_box_includes_edges():
    assert pta.in_box(39.60, -105.20, HOME["box"])
    assert not pta.in_box(39.59, -105.0, HOME["box"])


def test_masks_move_photos_to_the_stand_in():
    photos = [photo(T(2020, 1, 1), 39.70, -105.00), photo(T(2020, 1, 2), 40.5, -105.0)]
    out, masked = pta.apply_masks(photos, [HOME])
    assert masked == {0}
    assert (out[0].lat, out[0].lon, out[0].place) == (39.7392, -104.9903, "Denver, CO")
    assert (out[1].lat, out[1].lon) == (40.5, -105.0)


def test_stops_merge_nearby_photos_and_stand_in_absorbs():
    photos = [photo(T(2020, 1, 1), 39.7392, -104.9903), photo(T(2020, 1, 2), 39.7392, -104.9903),
              photo(T(2020, 1, 3), 41.0, -105.0), photo(T(2020, 1, 4), 41.05, -105.0)]
    stops = pta.build_stops(photos, {0, 1}, merge_km=25)
    assert [s.photos for s in stops] == [2, 2]
    assert stops[0].masked and not stops[1].masked
    assert stops[1].lat == pytest.approx(41.025)


def test_trips_run_from_home_to_home():
    stops = [pta.Stop(first=T(2020, 3, 1), last=T(2020, 3, 1), lat=0, lon=0, alt=None, place="", masked=True),
             pta.Stop(first=T(2020, 3, 5), last=T(2020, 3, 6), lat=1, lon=1, alt=None, place=""),
             pta.Stop(first=T(2020, 3, 9), last=T(2020, 3, 9), lat=0, lon=0, alt=None, place="", masked=True)]
    pta.assign_trips(stops)
    assert [s.trip for s in stops] == ["2020-03-1", "2020-03-1", "2020-03-2"]


def test_shape_rounds_skips_short_arcs_and_uses_departure_year():
    cfg = {"coord_decimals": 2, "min_arc_km": 25}
    stops = [pta.Stop(first=T(2019, 12, 30), last=T(2019, 12, 31), lat=39.123456, lon=-104.98765, alt=1609.4, place="A"),
             pta.Stop(first=T(2020, 1, 2), last=T(2020, 1, 2), lat=39.13, lon=-104.99, alt=None, place="B"),  # ~1 km: no arc
             pta.Stop(first=T(2020, 1, 5), last=T(2020, 1, 5), lat=41.0, lon=-105.0, alt=None, place="C")]
    years = pta.shape(stops, cfg)
    assert set(years) == {2019, 2020}
    assert years[2019]["stops"][0]["lat"] == 39.12 and years[2019]["stops"][0]["alt"] == 1609
    assert years[2019]["arcs"] == []
    (arc,) = years[2020]["arcs"]
    assert (arc["place1"], arc["place2"]) == ("B", "C")
    assert arc["time2"] > arc["time1"] >= 0
    assert years[2019]["months"][11] == 1


@pytest.mark.parametrize("now,final", [(T(2021, 3, 31), False), (T(2021, 4, 1), True)])
def test_a_year_is_final_once_past_the_buffer(now, final):
    assert pta.is_final(2020, now, 90) is final


def test_camera_filter_allowlist_years_denylist_and_unknown():
    cfg = {"cameras": ["iPhone 13 Pro", {"model": "iPhone 8", "from": 2017, "to": 2020}],
           "exclude_cameras": ["SM-G991U"], "unknown_camera": False}
    keep = pta.camera_filter(cfg)
    assert keep(photo(T(2023, 1, 1), 0, 0, camera="iphone 13 pro"))  # case-insensitive
    assert keep(photo(T(2018, 1, 1), 0, 0, camera="iPhone 8"))
    assert not keep(photo(T(2021, 1, 1), 0, 0, camera="iPhone 8"))  # outside the years owned
    assert not keep(photo(T(2023, 1, 1), 0, 0, camera="iPhone 13 Pro Max"))  # exact match only
    assert not keep(photo(T(2023, 1, 1), 0, 0, camera="SM-G991U"))
    assert not keep(photo(T(2023, 1, 1), 0, 0, camera=""))
    assert pta.camera_filter({**cfg, "cameras": [], "unknown_camera": True})(photo(T(2023, 1, 1), 0, 0))


def test_config_defaults(tmp_path):
    p = tmp_path / "c.toml"
    p.write_text('out_dir = "x"\n')
    cfg = pta.load_config(p)
    assert cfg["buffer_days"] == 90 and cfg["coord_decimals"] == 2 and cfg["unknown_camera"] is True
    assert cfg["cameras"] == [] and cfg["start_year"] == 0 and cfg["mask"] == []
