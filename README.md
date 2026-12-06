# pittman.dev portfolio · v2

**_Showcase current projects, contact, and some personal info, now with maps._**

Vite · Vue 3 · Vuetify 3 · MapLibre GL (OpenFreeMap tiles, no API key)

## Content and display are separate

| You want to change… | Edit | Code changes? |
|---|---|---|
| Name, nav, contact links, colors, fonts, hero map stops, basemap | `content/site.yml` | none |
| "Who" page text and photo | `content/about.yml` | none |
| Projects (order, text, links, tech, map pin) | `content/projects.yml` | none |
| Resume / education / skills (and career map pins) | `content/resume.yml` | none |
| Tech badge names and icons | `content/tech.yml` | none |
| Photo journeys on the map | `content/journeys/*.yml` (generated, see below) | none |
| Images, videos, PDFs | `public/media/...` | none |
| Layout, styling, behaviour | `src/` | yes |

Every content file is validated against `src/content/schema.js`. `npm run check:content`
(also run before every build) reports typos, unknown tech keys, bad coordinates and media
paths that don't exist. In dev, problems show up as a red banner on the page.

**YAML tips:** coordinates are `[longitude, latitude]`. Quote values that contain `: `, and
inside `{ … }` quote any value with a comma, e.g. `{ label: 'Madison, WI', center: [-89.41, 43.08] }`.

## Commands

```bash
npm install
npm run dev            # http://localhost:5173
npm run build          # check content, then build to dist/
npm run preview        # serve dist/
npm run check:content  # validate /content only
```

The site uses clean URLs (`/projects`), so the host must fall back to `index.html` for unknown
paths (Netlify/Vercel/Cloudflare Pages do this with a one-line rule; nginx: `try_files $uri /index.html`).

## Maps

- **Home:** the hero map flies between `hero.stops` in `site.yml` (motion is disabled for
  visitors who prefer reduced motion; `background` is the fallback image).
- **/map:** toggleable layers for projects (`location` in projects.yml), education & career
  (`location` in resume.yml, joined in date order) and photo journeys, which replay as an
  animated trace with photo popups. Deep links: `/map?focus=project:<id>`,
  `/map?focus=journey:<slug>`.
- Basemap: `map.style` in `site.yml`, any MapLibre style URL. For local development you can
  override it with `VITE_MAP_STYLE=...` in `.env.local`.

## Photo journeys

1. In Apple Photos, select the photos for one trip → **File → Export → Export N Photos…**,
   kind **JPEG**, tick **Include: Location**, and export into e.g. `photos-in/highline/`
   (`photos-in/` is git-ignored).
2. Once, create `.photo-privacy.json` (git-ignored) listing places that must never appear:
   ```json
   [{ "label": "home", "center": [-77.03, 38.89], "radius_km": 2 }]
   ```
3. Run:
   ```bash
   npm run photos -- photos-in/highline --title "Highline Trail" --max 30
   ```
   Photos without GPS or inside a privacy zone are skipped. The rest are ordered by capture
   time, resized, **stripped of all metadata** (including GPS), and written to
   `public/media/journeys/<slug>/` with `content/journeys/<slug>.yml`, where you can add
   captions. Options: `--slug`, `--date`, `--color "#FFB347"`, `--precision 3` (coarser
   coordinates), `--force` (overwrite an existing journey file).

## Versioning

`v1-legacy` is the original Create React App site. v2 work happens on `develop` and is
merged to `main` for releases tagged `v2.x.x` (annotated tags).
