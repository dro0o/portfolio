# Photo journeys pipeline

Turns the Apple Photos library on this Mac into **metadata-only** journey arcs for the globe. No photo, thumbnail or file name ever leaves the Mac. The output follows the deck.gl globe flight example: consecutive places become arcs `{time1, time2, lon1, lat1, alt1, lon2, lat2, alt2}`, with photo 1 as the start and photo 2 as the stop.

## What gets published

| Rule | Where it's set |
|---|---|
| Photos inside a mask (home and other sensitive areas) are moved to that mask's stand-in | `[[mask]]` in `config.local.toml` (git-ignored) |
| Only photos at least 90 days old | `buffer_days` |
| Coordinates rounded to 2 decimals (~1.1 km; 1 = ~11 km); a point that rounds into a mask becomes its stand-in | `coord_decimals` |
| Times stored as whole days, or whole hours with `time_unit = "hour"`; times at a stand-in always stay whole days | `time_unit` |
| Place labels read "City, ST" / "City, Country"; photos without a name get the nearest town (offline GeoNames data) | always |
| Shared-album, hidden and deleted photos are skipped | always |
| Photos sent to you (Messages "Shared with You") and photos added by listed apps are skipped | `skip_received`, `exclude_sources` |
| Only your cameras (optionally per year) | `cameras`, `exclude_cameras`, `unknown_camera` |
| Stops within 25 km merge; no arcs shorter than 10 km | `merge_km`, `min_arc_km` |
| A town you keep going back to (3+ trips, 2+ years) is shown at the town's center, with whole-day times: repeat visits are what give away family's and friends' homes | `recurring` |
| Altitude is never published | |

Output, one file per year, in `public/data/journeys/`:

- `index.json`: `{ version, buffer_days, years: { "2025": { file, arcs, stops, photos, months[12], final } } }`
- `2025.json`: `{ time_unit: "day" | "hour", arcs: [...], stops: [...] }`. Times are whole days or hours since Jan 1 (UTC) of that year.

A year is **final** once Jan 1 of the next year plus the buffer has passed. Final files are never rewritten unless you ask (`--rebuild 2025`), and CI rejects changes to them unless the PR sets `ALLOW_REBUILD=2025`.

## One-time setup (Mac)

```bash
brew install uv gh            # if missing
gh auth login                 # used by --publish to open the PR
cd scripts/photos
cp config.example.toml config.local.toml   # then enter the real mask box and stand-in
uv sync --extra mac           # Python 3.11+ venv with osxphotos
```

**Full Disk Access:** System Settings → Privacy & Security → Full Disk Access → add the `uv` binary (`which uv`) and your terminal. Without it the Photos library can't be read.

**CI secret:** paste the contents of `config.local.toml` into a GitHub Actions secret named `PHOTO_PRIVACY_TOML`. CI uses it only to check that nothing inside the box was published.

## Run

From the repo root, `npm run journeys` runs the script and `npm run journeys:check` runs the privacy check; pass flags after `--`, e.g. `npm run journeys -- --year current` or `npm run journeys -- --year 2025`. `--year` reads the whole library (so arcs across New Year still line up) but writes only the named years, rewriting them even if final. Photos still need to be older than `buffer_days` (90) to appear.

```bash
uv run --extra mac photos_to_arcs.py                 # write public/data/journeys/
uv run --extra mac photos_to_arcs.py --publish       # ...then branch, commit, push, open a PR to develop
uv run --extra mac photos_to_arcs.py --rebuild 2024  # rewrite a final year on purpose
uv run --extra mac photos_to_arcs.py --rebuild all   # rewrite every year, e.g. after changing coord_decimals
uv run --extra mac photos_to_arcs.py --year current # touch only this year (or --year 2025; repeatable)
uv run privacy_check.py --dir ../../public/data/journeys --config config.local.toml
```

Other flags: `--out DIR`, `--config FILE`, `--now 2026-12-14` (pretend date), `--base BRANCH`, `--start-year YEAR`, `--library PATH`, `--list-cameras` (models and counts), `--explain PLACE` (every photo whose place mentions PLACE, with its camera, source and why it is kept or dropped; `--explain camera:none` lists photos with no camera model, `--explain "near:LAT,LON,KM"` photos within KM of a point).

Fix a place name Photos got wrong with a rename rule (the city, or the whole label, near a point):
```toml
[[rename]]
place = "Livingstone, Zimbabwe"
near = [-17.9, 25.8]
radius_km = 25
to = "Victoria Falls"
```

Masks take three shapes (first match wins):
```toml
[[mask]]
name = "home"
box = [south, west, north, east]            # or
polygon = [[lon, lat], [lon, lat], ...]     # or
center = [lat, lon]
radius_km = 3.0
stand_in = { lat = ..., lon = ..., place = "Town, ST" }   # a public place inside the mask
```

## Weekly schedule (launchd)

```bash
sed "s#__REPO__#$HOME/projects/portfolio#g" com.pittman.portfolio-photos.plist \
  > ~/Library/LaunchAgents/com.pittman.portfolio-photos.plist
launchctl load ~/Library/LaunchAgents/com.pittman.portfolio-photos.plist
launchctl start com.pittman.portfolio-photos     # run once now
tail -f /tmp/portfolio-photos.log
```

It runs Sundays at 10:17 with `--publish`, so new journeys arrive as a pull request you review and merge. Unload with `launchctl unload` on the same path.

## Developing without the real library

`fixtures/` holds 128 synthetic photos around a fake home near Denver:

```bash
uv run --python 3.12 --no-project python photos_to_arcs.py \
  --input-json fixtures/sample_photos.json --config fixtures/sample_config.toml --now 2026-12-14
```

That writes to `public/data/journeys-dev/` (git-ignored). Point the site at it with `VITE_JOURNEYS_BASE=/data/journeys-dev` in `.env.local`.

## Tests in CI

CI runs the tests with plain `pip`, installing the exact, hash-checked versions in `requirements-ci.txt` (pytest, reverse_geocoder, pycountry and what they need; no osxphotos).

That file is exported from your `uv.lock`. After changing the dependencies in `pyproject.toml`, or to take newer versions, refresh both from `scripts/photos`:

```bash
uv lock --upgrade      # or just `uv lock` after editing pyproject.toml
uv export --frozen --group dev --no-emit-project --format requirements-txt -o requirements-ci.txt
uv run --group dev pytest -q
```
