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
    assert stops[1].lat in (41.0, 41.05)  # one of its photos, not the average


def test_trips_run_from_home_to_home():
    stops = [pta.Stop(first=T(2020, 3, 1), last=T(2020, 3, 1), lat=0, lon=0, alt=None, place="", masked=True),
             pta.Stop(first=T(2020, 3, 5), last=T(2020, 3, 6), lat=1, lon=1, alt=None, place=""),
             pta.Stop(first=T(2020, 3, 9), last=T(2020, 3, 9), lat=0, lon=0, alt=None, place="", masked=True)]
    pta.assign_trips(stops)
    assert [s.trip for s in stops] == ["2020-03-1", "2020-03-1", "2020-03-2"]


def test_shape_rounds_skips_short_arcs_and_uses_departure_year():
    cfg = {"coord_decimals": 2, "min_arc_km": 25, "mask": []}
    stops = [pta.Stop(first=T(2019, 12, 30), last=T(2019, 12, 31), lat=39.123456, lon=-104.98765, alt=1609.4, place="A"),
             pta.Stop(first=T(2020, 1, 2), last=T(2020, 1, 2), lat=39.13, lon=-104.99, alt=None, place="B"),  # ~1 km: no arc
             pta.Stop(first=T(2020, 1, 5), last=T(2020, 1, 5), lat=41.0, lon=-105.0, alt=None, place="C")]
    years = pta.shape(stops, cfg)
    assert set(years) == {2019, 2020}
    assert years[2019]["stops"][0]["lat"] == 39.12 and "alt" not in years[2019]["stops"][0]  # altitude is never published
    assert years[2019]["arcs"] == []
    (arc,) = years[2020]["arcs"]
    assert (arc["place1"], arc["place2"]) == ("B, CO", "C, WY")  # state added from the gazetteer
    assert (arc["time1"], arc["time2"]) == (1, 4)  # whole days since Jan 1
    assert years[2019]["stops"][0]["time"] == 363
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
    assert cfg["buffer_days"] == 90 and cfg["coord_decimals"] == 1 and cfg["unknown_camera"] is True
    assert cfg["skip_received"] is True and cfg["exclude_sources"] == []
    assert cfg["cameras"] == [] and cfg["start_year"] == 0 and cfg["mask"] == []


def test_mask_shapes():
    poly = {"polygon": [[-105.2, 39.6], [-105.2, 39.8], [-104.9, 39.8], [-104.9, 39.6], [-105.2, 39.6]]}
    assert pta.in_mask(39.7, -105.0, poly) and not pta.in_mask(39.9, -105.0, poly)
    circle = {"center": [39.74, -104.99], "radius_km": 3}
    assert pta.in_mask(39.75, -104.99, circle) and not pta.in_mask(39.80, -104.99, circle)
    assert pta.in_mask(39.7, -105.0, HOME)


def test_masks_use_polygons_and_radii():
    masks = [{"name": "r", "center": [41.0, -105.0], "radius_km": 2, "stand_in": {"lat": 41.0, "lon": -105.0, "place": "Town"}}]
    out, masked = pta.apply_masks([photo(T(2020, 1, 1), 41.01, -105.0)], masks)
    assert masked == {0} and out[0].place == "Town"


def test_a_point_that_rounds_into_a_mask_becomes_the_stand_in():
    cfg = {"coord_decimals": 1, "mask": [HOME]}
    # just outside the box, but at one decimal it rounds to 39.8, -105.2: inside
    assert pta.published_point(39.83, -105.21, "Golden, CO", cfg) == (39.7, -105.0, "Denver, CO")
    assert pta.published_point(40.5, -105.0, "Elsewhere", cfg) == (40.5, -105.0, "Elsewhere, CO")


def test_source_filter_drops_received_and_excluded_apps():
    keep = pta.source_filter({"skip_received": True, "exclude_sources": ["WhatsApp"], "exclude_photos": []})
    assert keep(photo(T(2023, 1, 1), 0, 0, source="Camera / com.apple.camera"))
    assert not keep(photo(T(2023, 1, 1), 0, 0, received=True))
    assert not keep(photo(T(2023, 1, 1), 0, 0, source="WhatsApp / net.whatsapp.WhatsApp"))
    assert pta.source_filter({"skip_received": False, "exclude_sources": [], "exclude_photos": []})(photo(T(2023, 1, 1), 0, 0, received=True))


def test_config_rejects_a_mask_without_a_shape(tmp_path):
    p = tmp_path / "c.toml"
    p.write_text('[[mask]]\nname = "x"\nstand_in = { lat = 0.0, lon = 0.0 }\n')
    with pytest.raises(SystemExit):
        pta.load_config(p)


places = pytest.importorskip("places")
pytest.importorskip("reverse_geocoder")


def test_places_use_state_codes_and_country_names():
    assert places.label(37.33, -80.64, "Pembroke") == "Pembroke, VA"
    assert places.label(51.75, -1.26, "Oxford") == "Oxford, United Kingdom"


def test_places_fill_a_missing_name_with_the_nearest_town():
    name, state = places.label(40.44, -79.99).split(", ")
    assert state == "PA" and name


def test_published_points_normalize_photos_regions():
    cfg = {"coord_decimals": 1, "mask": []}
    assert pta.published_point(38.89, -77.43, "Chantilly, Baltimore-Washington Metropolitan Area", cfg)[2] == "Chantilly, VA"
    lat, lon, place = pta.published_point(40.44, -79.99, "", cfg)
    assert place.endswith(", PA") and (lat, lon) == (40.4, -80.0)


def test_exclude_photos_by_uuid():
    keep = pta.source_filter({"skip_received": False, "exclude_sources": [], "exclude_photos": ["abc-123"]})
    assert not keep(photo(T(2015, 9, 2), 26.3, 127.8, uuid="ABC-123"))
    assert keep(photo(T(2015, 9, 2), 26.3, 127.8, uuid="DEF-456"))


def test_a_bare_country_is_not_used_as_a_city():
    lat, lon, place = pta.published_point(26.33, 127.80, "Japan", {"coord_decimals": 1, "mask": []})
    assert place.endswith(", Japan") and not place.startswith("Japan,")


def test_hourly_times_keep_stand_ins_to_the_day():
    cfg = {"coord_decimals": 1, "min_arc_km": 10, "mask": [HOME], "time_unit": "hour"}
    home = pta.Stop(first=T(2020, 1, 2, 6), last=T(2020, 1, 2, 7, 30), lat=39.74, lon=-104.99, alt=None, place="Denver, CO", masked=True)
    away = pta.Stop(first=T(2020, 1, 2, 15, 45), last=T(2020, 1, 3, 9), lat=41.0, lon=-105.0, alt=None, place="C")
    years = pta.shape([home, away], cfg)
    (arc,) = years[2020]["arcs"]
    assert arc["time1"] == 24  # leaving home: Jan 2, no hour
    assert arc["time2"] == 24 + 15  # arriving away: Jan 2, 15:00
    assert [s["time"] for s in years[2020]["stops"]] == [24, 39]


def test_rename_rules():
    cfg = {"coord_decimals": 1, "mask": [], "rename": [
        {"place": "Livingstone", "near": [-17.92, 25.86], "radius_km": 20, "to": "Victoria Falls"},
        {"place": "Senanga", "near": [-17.3, 23.0], "radius_km": 30, "to": "Sioma"}]}
    assert pta.published_point(-17.93, 25.85, "Livingstone, Zambia", cfg)[2].startswith("Victoria Falls, ")
    assert pta.published_point(-17.30, 23.02, "Senanga, Zambia", cfg)[2] == "Sioma, Zambia"
    assert pta.published_point(-16.12, 23.30, "Senanga, Zambia", cfg)[2] == "Senanga, Zambia"  # the real Senanga


def test_a_merged_stop_sits_on_a_photo_not_the_average():
    # photos on two sides of a bay: the average is in the water, the stop is one of the photos
    when = T(2020, 1, 1)
    shots = [pta.Photo(when=when + dt.timedelta(hours=i), lat=lat, lon=lon, alt=None, place="Bay")
             for i, (lat, lon) in enumerate([(37.80, -122.40), (37.80, -122.30), (37.81, -122.39)])]
    (stop,) = pta.build_stops(shots, set(), 25)
    assert (stop.lat, stop.lon) in [(p.lat, p.lon) for p in shots]
    assert stop.photos == 3


def test_photos_at_two_different_stand_ins_stay_two_stops():
    other = {"name": "other", "center": [40.5, -105.0], "radius_km": 5,
             "stand_in": {"lat": 40.45, "lon": -105.05, "place": "Elsewhere, CO"}}
    shots = [photo(T(2020, 1, 1), 39.70, -105.10), photo(T(2020, 1, 2), 40.50, -105.00)]
    out, masked = pta.apply_masks(shots, [HOME, other])
    stops = pta.build_stops(out, masked, 25)
    assert [s.place for s in stops] == ["Denver, CO", "Elsewhere, CO"]


def test_recurring_places_move_to_the_town_with_whole_days():
    # three trips over two years to the same street in Boulder: published at Boulder's center, by the day
    def stop(when, trip, lat=40.0274, lon=-105.2519):
        return pta.Stop(first=when, last=when, lat=lat, lon=lon, alt=None, place="Boulder", trip=trip)
    stops = [stop(T(2019, 5, 1, 15), "a"), stop(T(2019, 12, 24, 15), "b"), stop(T(2020, 7, 4, 15), "c"),
             stop(T(2020, 8, 1, 15), "c", lat=35.0, lon=139.0)]  # a one-off far away stays as it was
    assert pta.coarsen_recurring(stops, {"recurring": {"trips": 3, "years": 2}}) == 3
    _, tlat, tlon = pta.places.town(40.0274, -105.2519)
    assert all((s.lat, s.lon, s.coarse) == (tlat, tlon, True) for s in stops[:3])
    assert (stops[3].lat, stops[3].coarse) == (35.0, False)
    years = pta.shape(stops, {"coord_decimals": 2, "min_arc_km": 10, "mask": [], "time_unit": "hour"})
    assert all(s["time"] % 24 == 0 for s in years[2019]["stops"])  # whole days, not the hour


def test_recurring_needs_enough_trips_and_years():
    stops = [pta.Stop(first=T(2019, m, 1), last=T(2019, m, 1), lat=40.0274, lon=-105.2519, alt=None, place="Boulder", trip=f"t{m}")
             for m in (1, 2, 3)]  # three trips, one year
    assert pta.coarsen_recurring(stops, {"recurring": {"trips": 3, "years": 2}}) == 0
    assert pta.coarsen_recurring(stops, {"recurring": {}}) == 0
