#!/usr/bin/env python3
"""
CI guard for published photo journeys (public/data/journeys). Fails the build when:

  1. any stop or arc endpoint lies inside a mask box anywhere other than that box's stand-in
  2. altitude is published, or coordinates carry more decimals than coord_decimals; times are finer than the configured time_unit
     (day or hour), or a stand-in time carries an hour of day
  3. a year that was final at the base commit changed, unless ALLOW_REBUILD lists it (e.g. "2019,2020")
  4. a year file is missing from, or disagrees with, index.json

The private config comes from the PHOTO_PRIVACY_TOML secret (or --config). Without it, checks 1-2 are skipped
with a warning so forks and local builds still work; CI on the main repo always has it.

    python privacy_check.py [--dir public/data/journeys] [--base origin/develop]
"""
from __future__ import annotations

import argparse
import json
import os
import subprocess
import sys
import tomllib
from pathlib import Path

from photos_to_arcs import in_mask

HERE = Path(__file__).resolve().parent
REPO = HERE.parent.parent


def decimals(v: float) -> int:
    s = repr(float(v))
    return len(s.split(".")[1].rstrip("0")) if "." in s else 0


def points(body: dict):
    for s in body.get("stops", []):
        yield "stop", s["lat"], s["lon"], s.get("place", "")
    for a in body.get("arcs", []):
        yield "arc start", a["lat1"], a["lon1"], a.get("place1", "")
        yield "arc end", a["lat2"], a["lon2"], a.get("place2", "")


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--dir", type=Path, default=REPO / "public/data/journeys")
    ap.add_argument("--config", type=Path)
    ap.add_argument("--base", help="git ref to compare final years against (e.g. origin/develop)")
    args = ap.parse_args(argv)

    errors: list[str] = []
    text = args.config.read_text() if args.config else os.environ.get("PHOTO_PRIVACY_TOML")
    cfg = tomllib.loads(text) if text else None
    if cfg is None:
        print("::warning::PHOTO_PRIVACY_TOML not set: mask and precision checks skipped")

    idx_path = args.dir / "index.json"
    if not idx_path.exists():
        print("no journeys published yet")
        return 0
    index = json.loads(idx_path.read_text())
    for year, meta in index.get("years", {}).items():
        f = args.dir / meta["file"]
        if not f.exists():
            errors.append(f"index.json lists {meta['file']} but it does not exist")
            continue
        body = json.loads(f.read_text())
        if len(body.get("arcs", [])) != meta.get("arcs") or len(body.get("stops", [])) != meta.get("stops"):
            errors.append(f"{f.name}: counts disagree with index.json")
        unit = body.get("time_unit")
        allowed = {cfg.get("time_unit", "day")} if cfg else {"day", "hour"}
        if unit not in allowed:
            errors.append(f"{f.name}: time_unit is {unit!r}, expected {' or '.join(sorted(allowed))}; regenerate it")
        if any(k in x for x in body.get("stops", []) + body.get("arcs", []) for k in ("alt", "alt1", "alt2")):
            errors.append(f"{f.name}: altitude is published; regenerate it")
        times = [s.get("time") for s in body.get("stops", [])] + [t for a in body.get("arcs", []) for t in (a.get("time1"), a.get("time2"))]
        if any(not isinstance(t, int) for t in times):
            errors.append(f"{f.name}: a time is not a whole number of days")
        if cfg:
            n = cfg.get("coord_decimals", 1)
            # messages name the file, the kind of point and its place, never coordinates: CI logs can be public
            stand_ins = {(round(m["stand_in"]["lat"], n), round(m["stand_in"]["lon"], n)) for m in cfg.get("mask", [])}
            if unit == "hour":  # arriving at or leaving a stand-in only ever shows the day
                home = [s["time"] for s in body.get("stops", []) if (s["lat"], s["lon"]) in stand_ins]
                home += [a["time1"] for a in body.get("arcs", []) if (a["lat1"], a["lon1"]) in stand_ins]
                home += [a["time2"] for a in body.get("arcs", []) if (a["lat2"], a["lon2"]) in stand_ins]
                if any(isinstance(t, int) and t % 24 for t in home):
                    errors.append(f"{f.name}: a time at a stand-in shows the hour of day")
            for kind, lat, lon, place in points(body):
                if decimals(lat) > n or decimals(lon) > n:
                    errors.append(f"{f.name}: a {kind} ({place}) has more than {n} decimals")
                for m in cfg.get("mask", []):
                    if in_mask(lat, lon, m) and (lat, lon) not in stand_ins:
                        errors.append(f"{f.name}: a {kind} ({place}) is inside mask '{m.get('name')}'")

    if args.base:
        allowed = {y.strip() for y in os.environ.get("ALLOW_REBUILD", "").split(",") if y.strip()}
        rel = args.dir.resolve().relative_to(REPO)
        try:
            base_index = json.loads(subprocess.check_output(["git", "show", f"{args.base}:{rel}/index.json"], cwd=REPO, text=True, stderr=subprocess.DEVNULL))
        except subprocess.CalledProcessError:
            base_index = {"years": {}}
        for year, meta in base_index.get("years", {}).items():
            if not meta.get("final") or year in allowed:
                continue
            try:
                before = subprocess.check_output(["git", "show", f"{args.base}:{rel}/{meta['file']}"], cwd=REPO, text=True)
            except subprocess.CalledProcessError:
                continue
            now_path = args.dir / meta["file"]
            if not now_path.exists() or now_path.read_text() != before:
                errors.append(f"{meta['file']} is final and changed; set ALLOW_REBUILD={year} if this is a deliberate rebuild")

    for e in errors:
        print(f"::error::{e}")
    print(f"privacy check: {len(errors)} problem(s), {len(index.get('years', {}))} year file(s)")
    return 1 if errors else 0


if __name__ == "__main__":
    raise SystemExit(main())
