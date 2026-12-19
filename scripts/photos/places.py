"""Consistent place labels for published stops, from an offline gazetteer (GeoNames cities with
population over 1,000, bundled with the reverse_geocoder package; country and state names from pycountry).

    label(lat, lon, city="")  ->  "Pembroke, VA" or "Oxford, United Kingdom"

Photos' own city name is kept when it has one; the state or country always comes from the gazetteer, so
labels read the same everywhere (Photos sometimes gives regions such as "Shenandoah Valley" instead).
With no city, the nearest town in the gazetteer is used. Without the packages, labels pass through as given.
"""
from __future__ import annotations

from functools import lru_cache

try:
    import pycountry  # type: ignore
    import reverse_geocoder  # type: ignore
    AVAILABLE = True
except ImportError:  # pragma: no cover - exercised only where the packages are missing
    AVAILABLE = False


@lru_cache(maxsize=None)
def _nearest(lat: float, lon: float) -> dict:
    return reverse_geocoder.search([(lat, lon)], mode=1, verbose=False)[0]


@lru_cache(maxsize=None)
def _us_state_code(name: str) -> str:
    for s in pycountry.subdivisions.get(country_code="US") or []:
        if s.name == name:
            return s.code.split("-")[1]
    return name


@lru_cache(maxsize=None)
def _country(cc: str) -> str:
    c = pycountry.countries.get(alpha_2=cc)
    return (getattr(c, "common_name", None) or c.name) if c else cc


@lru_cache(maxsize=None)
def is_country(name: str) -> bool:
    """True for a bare country name such as "Japan" (Photos gives one when it has no city)."""
    if not AVAILABLE or not name:
        return False
    try:
        return bool(pycountry.countries.lookup(name))
    except LookupError:
        return False


def region(lat: float, lon: float) -> str:
    """'VA' for US states, otherwise the country's name."""
    g = _nearest(round(lat, 3), round(lon, 3))
    return _us_state_code(g["admin1"]) if g["cc"] == "US" else _country(g["cc"])


def label(lat: float, lon: float, city: str = "") -> str:
    """City (Photos' name, else the nearest gazetteer town) and its state or country."""
    if not AVAILABLE:
        return city
    if city:
        return f"{city}, {region(lat, lon)}"
    g = _nearest(round(lat, 3), round(lon, 3))
    tail = _us_state_code(g["admin1"]) if g["cc"] == "US" else _country(g["cc"])
    return f"{g['name']}, {tail}"


@lru_cache(maxsize=None)
def town(lat: float, lon: float) -> tuple[str, float, float]:
    """The gazetteer town nearest a point: (a key for it, its latitude, its longitude). A town's own point
    is in the town, so a place moved there stays on land (Duck, NC, not the sound beside it).
    Without the gazetteer: the point rounded to one decimal (about 11 km)."""
    if not AVAILABLE:
        k = (round(lat, 1), round(lon, 1))
        return f"{k[0]},{k[1]}", k[0], k[1]
    g = _nearest(round(lat, 3), round(lon, 3))
    return f"{g['name']}|{g['admin1']}|{g['cc']}", float(g["lat"]), float(g["lon"])
