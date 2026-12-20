#!/usr/bin/env python3
"""
Turn Apple Photos location metadata into privacy-screened arc data for the portfolio globe.

Only metadata is published (time, coarse location, place name, photo counts): never a photo.

    uv run photos_to_arcs.py                      # read the Photos library (macOS), update non-final years
    uv run photos_to_arcs.py --input-json f.json  # read photos from a JSON file instead (tests, other sources)
    uv run photos_to_arcs.py --rebuild 2019       # deliberately rewrite a final year
    uv run photos_to_arcs.py --rebuild all        # rewrite every year (after changing coord_decimals etc.)
    uv run photos_to_arcs.py --year current       # touch only this year (or --year 2025, repeatable)
    uv run photos_to_arcs.py --publish            # also commit to a branch and open a pull request

Output (out_dir in the config), shaped like the deck.gl flight example:
    index.json   years -> monthly photo counts, arc/stop counts, final flag
    <year>.json  time_unit: "day" or "hour" (config time_unit)
                 arcs:  trip, time1, time2 (whole days or hours since Jan 1 of that year, UTC), lon1, lat1, alt1,
                        lon2, lat2, alt2, place1, place2, km, photos
                 stops: trip, time, lon, lat, alt, place, photos

Privacy, in order:
    1. photos newer than buffer_days are ignored
    2. shared-album photos, photos received from others (Messages and other apps) and, if configured,
       other cameras are skipped
    3. any photo inside a mask (box, polygon or radius) takes its stand-in's location and place name
    4. nearby consecutive photos merge into one stop (merge_km); short moves make no arc (min_arc_km)
    5. a place you keep going back to (recurring: on 3+ trips across 2+ years) is published at its town's
       center with whole-day times, so a relative's or friend's home can't be found from it
    6. coordinates are rounded to coord_decimals (1 = about 11 km, 2 = about 1.1 km), times to whole hours
       or days; a point that rounds into a mask is moved to that mask's stand-in. Altitude is never published
A year is final once all of it is older than the buffer; final years are never rewritten without --rebuild.
"""
from __future__ import annotations

import argparse
import datetime as dt
import json
import math
import os
import subprocess
import sys
import tempfile
import tomllib
from dataclasses import dataclass, field
from pathlib import Path

import places

HERE = Path(__file__).resolve().parent
UTC = dt.timezone.utc
FORMAT_VERSION = 2  # 2: times are whole units of time_unit (day or hour); 1 was seconds


# ── Data ──────────────────────────────────────────────────────────────────────
@dataclass
class Photo:
    when: dt.datetime  # UTC
    lat: float
    lon: float
    alt: float | None = None
    place: str = ""
    camera: str = ""  # EXIF camera model, e.g. "iPhone 12 Pro"; "" when the photo has none
    source: str = ""  # app that added it to the library, e.g. "Camera" / "com.apple.camera", "Messages"
    received: bool = False  # sent to you (Messages "Shared with You", saved from a conversation)
    uuid: str = ""  # Photos' id for the photo (shown by --explain; used by exclude_photos)


@dataclass
class Stop:
    first: dt.datetime
    last: dt.datetime
    lat: float
    lon: float
    alt: float | None
    place: str
    photos: int = 1
    masked: bool = False
    coarse: bool = False  # a recurring place, published at its town's center with whole-day times
    trip: str = ""
    _lat_sum: float = field(default=0.0, repr=False)
    _lon_sum: float = field(default=0.0, repr=False)
    _pts: list = field(default_factory=list, repr=False)


def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = math.radians
    a = math.sin(r(lat2 - lat1) / 2) ** 2 + math.cos(r(lat1)) * math.cos(r(lat2)) * math.sin(r(lon2 - lon1) / 2) ** 2
    return 12742 * math.asin(math.sqrt(a))


def in_box(lat: float, lon: float, box: list[float]) -> bool:
    south, west, north, east = box
    return south <= lat <= north and west <= lon <= east


def in_polygon(lat: float, lon: float, ring: list[list[float]]) -> bool:
    """Ray casting; ring is [[lon, lat], ...] (GeoJSON order)."""
    inside = False
    for (x1, y1), (x2, y2) in zip(ring, ring[1:] + ring[:1]):
        if (y1 > lat) != (y2 > lat) and lon < x1 + (lat - y1) * (x2 - x1) / (y2 - y1):
            inside = not inside
    return inside


def in_mask(lat: float, lon: float, m: dict) -> bool:
    """A mask is a box [south, west, north, east], a polygon [[lon, lat], ...], or center + radius_km."""
    if "box" in m:
        return in_box(lat, lon, m["box"])
    if "polygon" in m:
        return in_polygon(lat, lon, m["polygon"])
    clat, clon = m["center"]
    return haversine_km(lat, lon, clat, clon) <= m["radius_km"]


def find_mask(lat: float, lon: float, masks: list[dict]) -> dict | None:
    return next((m for m in masks if in_mask(lat, lon, m)), None)


# ── Config ────────────────────────────────────────────────────────────────────
def load_config(path: Path | None) -> dict:
    text = os.environ.get("PHOTO_PRIVACY_TOML")  # CI passes the private config as a secret
    if path is None and text is None:
        path = HERE / "config.local.toml"
    if path is not None:
        if not path.exists():
            sys.exit(f"Config not found: {path}\nCopy config.example.toml to config.local.toml and fill it in.")
        text = path.read_text()
    cfg = tomllib.loads(text)
    cfg.setdefault("albums", [])
    cfg.setdefault("start_year", 0)  # ignore photos taken before this year (0 = no limit)
    cfg.setdefault("cameras", [])  # keep only these camera models (empty = any); see camera_filter
    cfg.setdefault("exclude_cameras", [])
    cfg.setdefault("unknown_camera", True)  # keep photos with no camera model in their metadata
    cfg.setdefault("skip_received", True)  # skip photos sent to you (Messages "Shared with You" and the like)
    cfg.setdefault("exclude_sources", [])  # apps whose imports are skipped, by name or bundle id ("WhatsApp")
    cfg.setdefault("exclude_photos", [])  # individual photos to skip, by the uuid --explain prints
    cfg.setdefault("library", "")  # path to a .photoslibrary; empty = the one Photos last opened
    cfg.setdefault("skip_shared", True)
    cfg.setdefault("buffer_days", 90)
    cfg.setdefault("coord_decimals", 1)
    cfg.setdefault("merge_km", 25.0)
    cfg.setdefault("time_unit", "day")  # "day" or "hour"; times at a mask's stand-in are always whole days
    cfg.setdefault("rename", [])  # [{ place = "Livingstone", near = [lat, lon], radius_km = 20, to = "Victoria Falls" }]
    if cfg["time_unit"] not in ("day", "hour"):
        sys.exit('time_unit must be "day" or "hour"')
    for r in cfg["rename"]:
        if not ({"near", "to"} <= r.keys()) or len(r["near"]) != 2:
            sys.exit("rename entries need near = [lat, lon] and to = \"New name\" (place and radius_km optional)")
    cfg.setdefault("min_arc_km", 10.0)
    cfg.setdefault("out_dir", "../../public/data/journeys")
    cfg.setdefault("mask", [])
    cfg.setdefault("recurring", {"trips": 3, "years": 2})  # {} turns it off
    for m in cfg["mask"]:
        name = m.get("name")
        if "box" in m:
            box = m["box"]
            if len(box) != 4 or not (box[0] < box[2] and box[1] < box[3]):
                sys.exit(f"mask '{name}': box must be [south, west, north, east]")
        elif "polygon" in m:
            if len(m["polygon"]) < 3 or any(len(p) != 2 for p in m["polygon"]):
                sys.exit(f"mask '{name}': polygon must be [[lon, lat], ...] with at least 3 points")
        elif "center" in m and "radius_km" in m:
            if len(m["center"]) != 2 or m["radius_km"] <= 0:
                sys.exit(f"mask '{name}': center is [lat, lon] and radius_km must be positive")
        else:
            sys.exit(f"mask '{name}': give a box, a polygon, or a center and radius_km")
        if "stand_in" not in m:
            sys.exit(f"mask '{name}': stand_in is required")
        if not in_mask(m["stand_in"]["lat"], m["stand_in"]["lon"], m):
            print(f"note: mask '{name}': its stand-in lies outside the mask", file=sys.stderr)
    return cfg


# ── Sources ───────────────────────────────────────────────────────────────────
def _place_from_names(names) -> str:
    """Build 'City, ST' or 'City, Country' from osxphotos PlaceNames (fields are lists)."""
    def first(attr):
        v = getattr(names, attr, None)
        return (v[0] if isinstance(v, (list, tuple)) and v else v) or ""
    city = first("city") or first("sub_administrative_area") or first("area_of_interest")
    region = first("state_province")
    country = first("country")
    tail = region if country in ("United States", "United States of America", "USA") and region else country
    return ", ".join(p for p in (city, tail) if p)


DEFAULT_LIBRARY = Path.home() / "Pictures" / "Photos Library.photoslibrary"


def open_library(osxphotos, library: str):
    """Open the configured library, else the one Photos last used, else ~/Pictures/Photos Library."""
    if library:
        path = Path(library).expanduser()
        if not path.exists():
            sys.exit(f"Photos library not found: {path}")
        return osxphotos.PhotosDB(dbfile=str(path))
    try:
        return osxphotos.PhotosDB()
    except FileNotFoundError:
        # osxphotos finds the last-used library through Photos' own preferences, which need
        # Full Disk Access to read; fall back to the default location
        if DEFAULT_LIBRARY.exists():
            return osxphotos.PhotosDB(dbfile=str(DEFAULT_LIBRARY))
        sys.exit(
            "Couldn't find the Photos library.\n"
            "  1. Give your terminal app Full Disk Access (System Settings > Privacy & Security), then reopen it, or\n"
            "  2. pass it explicitly:  --library \"~/Pictures/Photos Library.photoslibrary\"\n"
            "     (Photos > Settings > General shows the library's location)"
        )


def _camera(make, model) -> str:
    """Camera model as Photos shows it ("iPhone 12 Pro"); the make only when there is no model."""
    return str(model or make or "").strip()


def camera_filter(cfg: dict):
    """Build a test for Photo.camera from the config.

    cameras: models to keep, each a string ("iPhone 12 Pro") or a table limiting it to the
    years you had it ({ model = "iPhone 8", from = 2017, to = 2020 }). Empty = keep any.
    exclude_cameras: models to drop. unknown_camera: keep photos without a model.
    Models match case-insensitively and exactly; --list-cameras prints the names to use.
    """
    allow = []
    for c in cfg["cameras"]:
        if isinstance(c, str):
            allow.append((c.casefold(), 0, 9999))
        else:
            allow.append((str(c["model"]).casefold(), int(c.get("from", 0)), int(c.get("to", 9999))))
    deny = {str(c).casefold() for c in cfg["exclude_cameras"]}

    def keep(p: Photo) -> bool:
        cam = p.camera.casefold()
        if not cam:
            return bool(cfg["unknown_camera"])
        if cam in deny:
            return False
        return not allow or any(cam == m and lo <= p.when.year <= hi for m, lo, hi in allow)
    return keep


def list_cameras(photos: list[Photo]) -> None:
    by: dict[str, list[int]] = {}
    for p in photos:
        by.setdefault(p.camera or "(no camera info)", []).append(p.when.year)
    rows = sorted(by.items(), key=lambda kv: (-len(kv[1]), kv[0]))
    width = max((len(k) for k, _ in rows), default=10)
    print(f"{'camera model':<{width}}  photos  years")
    for name, years in rows:
        print(f"{name:<{width}}  {len(years):>6}  {min(years)}-{max(years)}")


def source_filter(cfg: dict):
    """Drop photos listed in exclude_photos, photos sent to you (skip_received) and photos added by apps
    listed in exclude_sources."""
    deny = [str(s).casefold() for s in cfg["exclude_sources"]]
    skip_ids = {str(u).upper() for u in cfg["exclude_photos"]}

    def keep(p: Photo) -> bool:
        if p.uuid and p.uuid.upper() in skip_ids:
            return False
        if cfg["skip_received"] and p.received:
            return False
        src = p.source.casefold()
        return not (src and any(d in src for d in deny))
    return keep


def explain(photos: list[Photo], text: str, cfg: dict) -> None:
    """Print every photo whose place mentions `text`, with the metadata the filters use and the verdict."""
    cam, src = camera_filter(cfg), source_filter(cfg)
    if text.casefold().startswith("near:"):  # near:LAT,LON[,KM] (default 1 km): photos taken around a point
        parts = [float(v) for v in text.split(":", 1)[1].split(",")]
        lat, lon, r = parts[0], parts[1], (parts[2] if len(parts) > 2 else 1.0)
        hits = [p for p in photos if haversine_km(lat, lon, p.lat, p.lon) <= r]
        print(f"{len(hits)} photos within {r:g} km of that point")
    elif text.casefold().startswith("camera:"):  # camera:none (no camera model), or camera:<part of a model>
        want = text.split(":", 1)[1].strip().casefold()
        none = want in ("", "none")
        hits = [p for p in photos if (not p.camera if none else want in p.camera.casefold())]
        print(f"{len(hits)} photos with camera '{want or 'none'}'")
    else:
        hits = [p for p in photos if text.casefold() in p.place.casefold()]
        print(f"{len(hits)} photos with '{text}' in their place name")
    for p in sorted(hits, key=lambda p: p.when):
        why = [r for r, bad in (("before start_year", cfg["start_year"] and p.when.year < cfg["start_year"]),
                                ("camera", not cam(p)), ("excluded/received/source", not src(p))) if bad]
        print(f"  {p.when:%Y-%m-%d}  {p.place:<32.32}  camera={p.camera or '(none)':<22.22} "
              f"source={p.source or '(none)':<34.34} received={'yes' if p.received else 'no':<3}  "
              f"-> {'dropped: ' + ', '.join(why) if why else 'KEPT'}  uuid={p.uuid or '-'}")


def read_photos_library(cfg: dict) -> list[Photo]:
    try:
        import osxphotos  # type: ignore
    except ImportError:
        sys.exit("osxphotos is not installed. On macOS run:  uv sync --extra mac")
    db = open_library(osxphotos, cfg["library"])
    found = db.photos(albums=cfg["albums"]) if cfg["albums"] else db.photos()
    out: list[Photo] = []
    for p in found:
        if getattr(p, "hidden", False) or getattr(p, "intrash", False):
            continue
        if cfg["skip_shared"] and getattr(p, "shared", False):
            continue
        received = bool(getattr(p, "syndicated", False) or getattr(p, "saved_to_library", False))
        by_name, by_id = getattr(p, "imported_by", (None, None)) or (None, None)
        lat, lon = getattr(p, "latitude", None), getattr(p, "longitude", None)
        if lat is None or lon is None or p.date is None:
            continue
        exif = getattr(p, "exif_info", None)
        alt = getattr(exif, "altitude", None)
        place = getattr(p, "place", None)
        out.append(Photo(when=p.date.astimezone(UTC), lat=float(lat), lon=float(lon),
                         alt=float(alt) if isinstance(alt, (int, float)) else None,
                         place=_place_from_names(getattr(place, "names", None)) if place else "",
                         camera=_camera(getattr(exif, "camera_make", None), getattr(exif, "camera_model", None)),
                         source=" / ".join(x for x in (by_name, by_id) if x), received=received,
                         uuid=str(getattr(p, "uuid", "") or "")))
    return out


def read_json(path: Path) -> list[Photo]:
    """A list of {date, latitude, longitude, altitude?, place?}; `osxphotos query --json` output also works."""
    rows = json.loads(path.read_text())
    out: list[Photo] = []
    for r in rows:
        lat, lon, when = r.get("latitude"), r.get("longitude"), r.get("date")
        if lat is None or lon is None or not when:
            continue
        if r.get("shared"):
            continue
        exif = r.get("exif_info") or {}
        camera = _camera(exif.get("camera_make"), exif.get("camera_model")) if isinstance(exif, dict) else ""
        camera = r.get("camera") or camera
        place = r.get("place") or ""
        if isinstance(place, dict):  # osxphotos JSON: place.name is the full name; keep its first parts
            place = ", ".join((place.get("name") or "").split(", ")[:2])
        d = dt.datetime.fromisoformat(str(when).replace("Z", "+00:00"))
        if d.tzinfo is None:
            d = d.replace(tzinfo=UTC)
        out.append(Photo(when=d.astimezone(UTC), lat=float(lat), lon=float(lon),
                         alt=r.get("altitude"), place=str(place), camera=str(camera),
                         source=str(r.get("source") or ""), received=bool(r.get("received") or r.get("syndicated")),
                         uuid=str(r.get("uuid") or "")))
    return out


# ── Transform ─────────────────────────────────────────────────────────────────
def apply_masks(photos: list[Photo], masks: list[dict]) -> tuple[list[Photo], set[int]]:
    masked: set[int] = set()
    for i, p in enumerate(photos):
        for m in masks:
            if in_mask(p.lat, p.lon, m):
                s = m["stand_in"]
                p.lat, p.lon, p.alt, p.place = s["lat"], s["lon"], s.get("alt"), s.get("place", "")
                masked.add(i)
                break
    return photos, masked


def build_stops(photos: list[Photo], masked: set[int], merge_km: float) -> list[Stop]:
    stops: list[Stop] = []
    for i, p in enumerate(photos):
        cur = stops[-1] if stops else None
        is_masked = i in masked
        if cur and not (cur.masked or is_masked) and haversine_km(cur.lat, cur.lon, p.lat, p.lon) <= merge_km:
            cur.photos += 1
            cur.last = p.when
            cur._lat_sum += p.lat
            cur._lon_sum += p.lon
            cur._pts.append((p.lat, p.lon))
            cur.lat, cur.lon = cur._lat_sum / cur.photos, cur._lon_sum / cur.photos
            if not cur.place and p.place:
                cur.place = p.place
        elif cur and cur.masked and is_masked and (cur.lat, cur.lon) == (p.lat, p.lon):
            # stand-in stops never move: they just absorb more photos at the same stand-in
            cur.photos += 1
            cur.last = p.when
        else:
            stops.append(Stop(first=p.when, last=p.when, lat=p.lat, lon=p.lon, alt=p.alt, place=p.place,
                              masked=is_masked, _lat_sum=p.lat, _lon_sum=p.lon, _pts=[(p.lat, p.lon)]))
    # publish a place a photo was actually taken, not the average of them: the average of photos around a
    # bay or along a coast can land in the water. Use the photo nearest the average.
    for st in stops:
        if not st.masked and len(st._pts) > 1:
            st.lat, st.lon = min(st._pts, key=lambda q: haversine_km(st.lat, st.lon, q[0], q[1]))
    return stops


def assign_trips(stops: list[Stop]) -> None:
    """A trip runs from one stand-in (home) stop to the next; named by the month it starts."""
    counts: dict[str, int] = {}
    trip = ""
    for s in stops:
        if s.masked or not trip:
            key = s.first.strftime("%Y-%m")
            counts[key] = counts.get(key, 0) + 1
            trip = f"{key}-{counts[key]}"
        s.trip = trip


def year_epoch(year: int) -> dt.datetime:
    return dt.datetime(year, 1, 1, tzinfo=UTC)


def days(t: dt.datetime, epoch: dt.datetime) -> int:
    return (t - epoch).days  # whole days, rounded down


def coarsen_recurring(stops: list[Stop], cfg: dict) -> int:
    """Move every unmasked stop in a town you visit on `trips`+ trips across `years`+ years to that town's
    center (and whole-day times): repeat visits are what give away the homes of family and friends.
    Returns how many stops moved."""
    rule = cfg.get("recurring") or {}
    if not rule:
        return 0
    groups: dict[str, list[Stop]] = {}
    for st in stops:
        if not st.masked:
            groups.setdefault(places.town(st.lat, st.lon)[0], []).append(st)
    moved = 0
    for group in groups.values():
        if len({s.trip for s in group}) >= rule.get("trips", 3) and len({s.first.year for s in group}) >= rule.get("years", 2):
            for st in group:
                _, st.lat, st.lon = places.town(st.lat, st.lon)
                st.coarse = True
                moved += 1
    return moved


def stamp(t: dt.datetime, epoch: dt.datetime, unit: str, at_home: bool) -> int:
    """Whole hours or days since epoch. Times at a mask's stand-in stay whole days (in that unit), so
    the data never shows what time of day you left or came home."""
    d = days(t, epoch)
    if unit == "day":
        return d
    return d * 24 if at_home else int((t - epoch).total_seconds() // 3600)


def renamed(lat: float, lon: float, place: str, cfg: dict) -> str:
    """Apply the config's rename rules: a city name near a point becomes another ("Livingstone" near the
    falls -> "Victoria Falls"). place, if given, must match the city ("Livingstone") or the whole label
    ("Livingstone, Zimbabwe")."""
    city = place.split(", ")[0] if place else ""
    for r in cfg.get("rename", []):
        if r.get("place") and r["place"].casefold() not in (city.casefold(), place.casefold()):
            continue
        if haversine_km(lat, lon, *r["near"]) <= r.get("radius_km", 10):
            return r["to"]
    return place


def published_point(lat: float, lon: float, place: str, cfg: dict, masked: bool = False) -> tuple[float, float, str]:
    """Round a point; if rounding lands it inside a mask, publish that mask's stand-in instead.

    Stand-ins keep the label from the config. Other points get a consistent "City, ST" / "City, Country"
    label: the city Photos gave, or else the town nearest the rounded point (never nearer than that)."""
    n = cfg["coord_decimals"]
    rlat, rlon = round(lat, n), round(lon, n)
    m = find_mask(rlat, rlon, cfg.get("mask", []))
    if m:
        s = m["stand_in"]
        return round(s["lat"], n), round(s["lon"], n), s.get("place", place)
    if masked:
        return rlat, rlon, place
    city = "" if not place or places.is_country(place) else place.split(", ")[0]  # a bare "Japan" is no city
    label = places.label(lat, lon, city) if city else places.label(rlat, rlon)
    new = renamed(lat, lon, label, cfg)
    return rlat, rlon, (places.label(lat, lon, new) if new != label else label)


def shape(stops: list[Stop], cfg: dict) -> dict[int, dict]:
    n = cfg["coord_decimals"]
    unit = cfg.get("time_unit", "day")
    stand_ins = {(round(m["stand_in"]["lat"], n), round(m["stand_in"]["lon"], n)) for m in cfg.get("mask", [])}
    years: dict[int, dict] = {}

    def year_of(t: dt.datetime) -> dict:
        y = t.year
        if y not in years:
            years[y] = {"arcs": [], "stops": [], "months": [0] * 12}
        return years[y]

    for s in stops:
        y = year_of(s.first)
        lat, lon, place = published_point(s.lat, s.lon, s.place, cfg, s.masked)
        y["stops"].append({"trip": s.trip, "time": stamp(s.first, year_epoch(s.first.year), unit, s.coarse or (lat, lon) in stand_ins),
                           "lon": lon, "lat": lat, "place": place, "photos": s.photos})
        y["months"][s.first.month - 1] += s.photos
    for a, b in zip(stops, stops[1:]):
        km = haversine_km(a.lat, a.lon, b.lat, b.lon)
        if km < cfg["min_arc_km"]:
            continue
        epoch = year_epoch(a.last.year)  # an arc belongs to the year it departs
        lat1, lon1, place1 = published_point(a.lat, a.lon, a.place, cfg, a.masked)
        lat2, lon2, place2 = published_point(b.lat, b.lon, b.place, cfg, b.masked)
        if (lat1, lon1) == (lat2, lon2):
            continue  # both ends rounded to the same point
        year_of(a.last)["arcs"].append({
            "trip": b.trip,
            "time1": stamp(a.last, epoch, unit, a.coarse or (lat1, lon1) in stand_ins),
            "time2": stamp(b.first, epoch, unit, b.coarse or (lat2, lon2) in stand_ins),
            "lon1": lon1, "lat1": lat1,
            "lon2": lon2, "lat2": lat2,
            "place1": place1, "place2": place2, "km": round(km), "photos": b.photos,
        })
    return years


def is_final(year: int, now: dt.datetime, buffer_days: int) -> bool:
    return year_epoch(year + 1) + dt.timedelta(days=buffer_days) <= now


# ── Output ────────────────────────────────────────────────────────────────────
def dump(obj) -> str:
    return json.dumps(obj, ensure_ascii=False, separators=(",", ":"), sort_keys=False) + "\n"


def write_output(years: dict[int, dict], out_dir: Path, cfg: dict, now: dt.datetime, rebuild: set[int],
                 only: set[int] | None = None) -> list[str]:
    """Write changed year files and the index. With `only`, touch just those years (final ones included)."""
    out_dir.mkdir(parents=True, exist_ok=True)
    idx_path = out_dir / "index.json"
    old = json.loads(idx_path.read_text()) if idx_path.exists() else {"years": {}}
    index_years = dict(old.get("years", {}))
    changed: list[str] = []
    for y in sorted(years):
        key = str(y)
        if only is not None and y not in only:
            continue
        prev = index_years.get(key)
        if prev and prev.get("final") and y not in rebuild and not (only and y in only):
            continue  # final years are frozen
        data = years[y]
        body = {"version": FORMAT_VERSION, "year": y, "epoch": year_epoch(y).isoformat().replace("+00:00", "Z"),
                "time_unit": cfg.get("time_unit", "day"), "arcs": data["arcs"], "stops": data["stops"]}
        text = dump(body)
        path = out_dir / f"{y}.json"
        if not path.exists() or path.read_text() != text:
            path.write_text(text)
            changed.append(path.name)
        index_years[key] = {"file": f"{y}.json", "arcs": len(data["arcs"]), "stops": len(data["stops"]),
                            "photos": sum(data["months"]), "months": data["months"],
                            "final": is_final(y, now, cfg["buffer_days"])}
    # drop years whose file was deleted or that fall before start_year
    for key in list(index_years):
        if not (out_dir / index_years[key]["file"]).exists() or int(key) < (cfg.get("start_year") or 0):
            del index_years[key]
    index = {"version": FORMAT_VERSION, "buffer_days": cfg["buffer_days"],
             "years": dict(sorted(index_years.items()))}
    text = dump(index)
    if not idx_path.exists() or idx_path.read_text() != text:
        idx_path.write_text(text)
        changed.append("index.json")
    return changed


# ── Publish: commit on a branch in a separate worktree and open a PR ─────────
def publish(out_dir: Path, changed: list[str], base: str) -> None:
    if not changed:
        print("Nothing changed; no pull request.")
        return
    repo = Path(subprocess.check_output(["git", "rev-parse", "--show-toplevel"], cwd=HERE, text=True).strip())
    rel = out_dir.resolve().relative_to(repo)
    branch = "photos/update-" + dt.datetime.now().strftime("%Y%m%d-%H%M")
    run = lambda *a, cwd=repo: subprocess.run(a, cwd=cwd, check=True)  # noqa: E731
    run("git", "fetch", "origin", base)
    with tempfile.TemporaryDirectory() as tmp:
        wt = Path(tmp) / "wt"
        run("git", "worktree", "add", "-b", branch, str(wt), f"origin/{base}")
        try:
            (wt / rel).mkdir(parents=True, exist_ok=True)
            for name in changed:
                (wt / rel / name).write_text((out_dir / name).read_text())
            run("git", "add", str(rel), cwd=wt)
            run("git", "commit", "-m", f"Update photo journeys ({', '.join(changed)})", cwd=wt)
            run("git", "push", "-u", "origin", branch, cwd=wt)
            run("gh", "pr", "create", "--base", base, "--head", branch, "--title", "Update photo journeys",
                "--body", "Automated update from photos_to_arcs.py. Privacy screen applied; CI re-checks it.", cwd=wt)
        finally:
            run("git", "worktree", "remove", "--force", str(wt))


def parse_year(text: str, now: dt.datetime) -> int:
    if text.lower() in ("current", "this", "now"):
        return now.year
    try:
        return int(text)
    except ValueError:
        raise argparse.ArgumentTypeError(f"not a year: {text!r} (use a year like 2025, or 'current')") from None


# ── Main ──────────────────────────────────────────────────────────────────────
def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--config", type=Path, help="default: config.local.toml next to this script")
    ap.add_argument("--input-json", type=Path, help="read photos from JSON instead of the Photos library")
    ap.add_argument("--library", help="path to a .photoslibrary (overrides 'library' in the config)")
    ap.add_argument("--start-year", type=int, help="ignore photos taken before this year (overrides 'start_year')")
    ap.add_argument("--list-cameras", action="store_true", help="print the camera models in the library and exit")
    ap.add_argument("--explain", metavar="PLACE", help="show why each photo whose place mentions PLACE is kept or dropped, then exit; "
                         "'camera:none' lists photos with no camera model, 'near:LAT,LON,KM' photos around a point")
    ap.add_argument("--out", type=Path, help="override out_dir from the config")
    ap.add_argument("--rebuild", action="append", default=[], metavar="YEAR",
                    help="rewrite a final year; repeatable; 'all' rewrites every year (after changing a setting)")
    ap.add_argument("--year", action="append", default=[], metavar="YEAR",
                    help="only update this year ('current' = this year); repeatable; rewrites it even if final")
    ap.add_argument("--now", help="pretend it is this ISO date (testing)")
    ap.add_argument("--publish", action="store_true", help="commit to a new branch and open a PR (needs gh)")
    ap.add_argument("--base", default="develop", help="branch the PR targets (default: develop)")
    args = ap.parse_args(argv)

    cfg = load_config(args.config)
    if args.library:
        cfg["library"] = args.library
    if args.start_year is not None:
        cfg["start_year"] = args.start_year
    now = dt.datetime.fromisoformat(args.now).replace(tzinfo=UTC) if args.now else dt.datetime.now(UTC)
    cutoff = now - dt.timedelta(days=cfg["buffer_days"])
    out_dir = (args.out or (HERE / cfg["out_dir"])).resolve()
    try:
        only = {parse_year(y, now) for y in args.year} or None
    except argparse.ArgumentTypeError as e:
        ap.error(str(e))

    photos = read_json(args.input_json) if args.input_json else read_photos_library(cfg)
    total = len(photos)
    if args.explain:
        explain(photos, args.explain, cfg)
        return 0
    if cfg["start_year"]:
        before = len(photos)
        photos = [p for p in photos if p.when.year >= cfg["start_year"]]
        print(f"{before - len(photos)} photos before {cfg['start_year']} ignored")
    if args.list_cameras:
        list_cameras(photos)
        return 0
    before = len(photos)
    photos = [p for p in photos if source_filter(cfg)(p)]
    if before - len(photos):
        print(f"{before - len(photos)} photos received from others or from excluded apps ignored")
    if cfg["cameras"] or cfg["exclude_cameras"] or not cfg["unknown_camera"]:
        before = len(photos)
        photos = [p for p in photos if camera_filter(cfg)(p)]
        print(f"{before - len(photos)} photos from other cameras ignored")
    photos = sorted((p for p in photos if p.when <= cutoff), key=lambda p: p.when)
    photos, masked = apply_masks(photos, cfg["mask"])
    stops = build_stops(photos, masked, cfg["merge_km"])
    assign_trips(stops)
    coarse = coarsen_recurring(stops, cfg)
    years = shape(stops, cfg)
    rebuild = set(years) if "all" in [r.lower() for r in args.rebuild] else {parse_year(r, now) for r in args.rebuild}
    changed = write_output(years, out_dir, cfg, now, rebuild, only)

    arcs = sum(len(y["arcs"]) for y in years.values())
    print(f"{total} photos with location, {len(photos)} older than {cfg['buffer_days']} days "
          f"({len(masked)} masked) -> {len(stops)} stops ({coarse} at recurring places, shown by town), {arcs} arcs across {len(years)} years")
    if only:
        for y in sorted(only - set(years)):
            print(f"{y}: no publishable photos (newer than {cfg['buffer_days']} days, filtered out, or before start_year)")
    print("changed: " + (", ".join(changed) if changed else "nothing"))
    if args.publish:
        publish(out_dir, changed, args.base)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
