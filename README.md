# pittman.dev · v3

**_One page: a night-sky globe of projects, career and travel, with a card for the details._**

<p align="center">
  <a href="https://pittman.dev"><img src="public/media/img/poster/portfolioPoster.png" width="860" alt="pittman.dev: a globe of projects, career and travel, with the About card and the timeline"></a>
</p>

<p align="center">
  <img src="public/media/img/tech/vue.svg" height="28" alt="Vue" title="Vue">&nbsp;&nbsp;<img src="public/media/img/tech/vite.svg" height="28" alt="Vite" title="Vite">&nbsp;&nbsp;<img src="public/media/img/tech/vitest.svg" height="28" alt="Vitest" title="Vitest">&nbsp;&nbsp;<img src="public/media/img/tech/vuetify.svg" height="28" alt="Vuetify" title="Vuetify">&nbsp;&nbsp;<img src="public/media/img/tech/maplibre.svg" height="28" alt="MapLibre GL" title="MapLibre GL">&nbsp;&nbsp;<img src="public/media/img/tech/deckgl.png" height="28" alt="deck.gl" title="deck.gl">&nbsp;&nbsp;<img src="public/media/img/tech/python.png" height="28" alt="Python" title="Python">&nbsp;&nbsp;<img src="public/media/img/tech/playwright.svg" height="28" alt="Playwright" title="Playwright">&nbsp;&nbsp;<img src="public/media/img/tech/github_actions.svg" height="28" alt="GitHub Actions" title="GitHub Actions">&nbsp;&nbsp;<img src="public/media/img/tech/terraform.svg" height="28" alt="Terraform" title="Terraform">&nbsp;&nbsp;<picture><source media="(prefers-color-scheme: dark)" srcset="public/media/img/tech/aws.svg"><img src="docs/readme/aws-light.svg" height="28" alt="AWS" title="AWS"></picture>&nbsp;&nbsp;<picture><source media="(prefers-color-scheme: dark)" srcset="public/media/img/tech/umami.svg"><img src="docs/readme/umami-light.svg" height="28" alt="Umami" title="Umami"></picture>
</p>

https://github.com/user-attachments/assets/96cce6f8-5d95-408e-8e40-2d3e52e88ff8

## Built with

| Layer | Tools |
|---|---|
| **Front end** | [Vue 3](https://vuejs.org) · [Vite](https://vite.dev) · [Vuetify 3](https://vuetifyjs.com) |
| **Maps** | [MapLibre GL](https://maplibre.org) (globe projection) · [deck.gl](https://deck.gl) (animated arcs) · [OpenFreeMap](https://openfreemap.org) tiles |
| **Content** | YAML files in `content/`, validated with [Zod](https://zod.dev) |
| **Travel data** | [Python](https://www.python.org) · [osxphotos](https://github.com/RhetTbull/osxphotos) (Apple Photos metadata → privacy-screened arcs) |
| **Testing** | [Vitest](https://vitest.dev) · [Playwright](https://playwright.dev) · [pytest](https://pytest.org) |
| **CI/CD** | [GitHub Actions](https://github.com/features/actions): tests on every push, deploys from `main` |
| **Hosting** | AWS S3 · CloudFront · Route 53, managed with [Terraform](https://www.terraform.io) |
| **Analytics** | [Umami](https://umami.is), self-hosted on AWS Lightsail at analytics.pittman.dev ([`infra/analytics/README.md`](infra/analytics/README.md)) |

## Quick start

```bash
npm install
npm run dev            # http://localhost:5173
npm test               # every test suite, then a summary
npm run build          # validate /content, then build to dist/
npm run preview        # serve dist/
```

## What's on the page

Everything is one page. `/`, `/who`, `/projects` and `/resume` open the card on that tab; a hash selects an item (`/projects#glacier-social`). Old `/map?focus=project:<id>` links redirect.

- **Card** (left; a bottom sheet on phones): About (with *Travel Highlights*, buttons that replay a trip on the globe), Projects (poster, preview video, links, tech) and Resume. On phones, drag or tap the bar at the top of the sheet to open or close it; nothing else changes its height.
- **Globe:** projects as regions, work, study and certifications as pins (hollow when remote), travel as stops and arcs that fade from deep blue (oldest) to mint (newest). Selecting anything flies to it and pulses it in its own color; tooltips stay on their point and out from under the timeline.
- **Layer chips:** Projects, Work & Study, Travels (top right; on phones behind the layers button in the timeline).
- **Timeline:** photo histogram and Study/Work/Certs lanes. Drag across months to focus, tap a year, drag the window to move it, arrow keys move it a month (Shift: a year). **Play** rolls a 12-month window through time, following the travel (pulling out ahead of long flights) and ends back at the opening view. The **globe button** resets to that opening view: all years, every layer, the globe slowly turning.

Colors come from the logo: its bright outline gradient (`site.yml` theme) is for buttons and tabs only; the data uses the logo's soft fill colors (`src/lib/career.js`, `src/lib/journeys.js`).

## Content and display are separate

| You want to change… | Edit | Code changes? |
|---|---|---|
| Name, contact links, logo, theme colors, fonts, basemap | `content/site.yml` | none |
| About text, tagline, photo, Travel Highlights (`trips`) | `content/about.yml` | none |
| Projects (order, text, links, tech, location, region, footprint) | `content/projects.yml` | none |
| Project region outlines / footprints | `content/regions/*.geojson`, `content/footprints/` (`npm run regions`) | none |
| Resume, education, certifications, skills (and their pins and lanes) | `content/resume.yml` | none |
| Tech badge names and icons | `content/tech.yml` | none |
| Travel arcs and stops | `public/data/journeys/` (generated, see below) | none |
| Images, videos, PDFs | `public/media/...` | none |
| Layout, styling, behaviour | `src/` | yes |

Every content file is validated against `src/content/schema.js`: `npm run check:content` (also run before every build) reports typos, unknown tech keys, bad coordinates, ids that won't work in URLs and missing media. In dev, problems show as a red banner. **YAML tips:** coordinates are `[longitude, latitude]`; quote values containing `: `, and inside `{ … }` quote any value with a comma: `{ label: 'Madison, WI', center: [-89.41, 43.08] }`.

For local development you can point at another basemap or journey data in `.env.local`: `VITE_MAP_STYLE=...`, `VITE_JOURNEYS_BASE=/data/journeys-dev`.

## Travel data from Apple Photos

`scripts/photos/photos_to_arcs.py` reads photo **metadata only** (time, place, camera, never the photos) from the Photos library on the Mac and writes one file per year to `public/data/journeys/`. Details, setup and every option: [`scripts/photos/README.md`](scripts/photos/README.md).

```bash
npm run journeys                          # update the years that aren't final yet
npm run journeys -- --year current        # just this year (or --year 2025; repeatable)
npm run journeys -- --rebuild all         # rewrite every year, e.g. after changing masks or precision
npm run journeys -- --explain Zambia      # why each photo with "Zambia" in its place is kept or dropped
npm run journeys -- --explain camera:none # photos with no camera model
npm run journeys -- --explain "near:38.88,-77.45,0.8"   # photos within 0.8 km of a point
npm run journeys:check                    # the privacy check CI runs
```

Privacy, all configured in the git-ignored `scripts/photos/config.local.toml`:
- only photos older than 90 days; shared, received and listed photos and other cameras are skipped;
- **masks** (box, polygon or radius) move everything inside them to a public stand-in, with whole-day times;
- a town you keep returning to (3+ trips over 2+ years) is shown only at the town's center, by the day;
- coordinates are rounded to 2 decimals (~1 km) and altitude is never published;
- years become final once past the buffer and only change on purpose (`--rebuild`; CI enforces it on PRs).

The same config goes in the `PHOTO_PRIVACY_TOML` GitHub secret (`pbcopy < scripts/photos/config.local.toml`, then paste it over the secret) so CI can check the published files against the masks. Update it whenever the masks change.

## Deploy

**CI/CD** (`.github/workflows/ci.yml`): every push to `main` or `develop`, every version tag and every pull request runs the privacy check, the unit and integration tests, the Python tests and the build side by side, then the browser tests against that build. Other branches are tested once they have a pull request. A push to **`main`** then deploys the tested build, once every check has passed:

1. signs in to AWS with GitHub's short-lived OIDC token (no AWS keys in GitHub; only the `production` environment of this repo, limited to `main`, can take the role);
2. uploads to S3: fingerprinted `assets/` cached for a year, everything else rechecked by browsers on each visit but kept by CloudFront until the next deploy, old files removed last. `spatialanalysis/` (a separate demo deployed by hand) is never touched;
3. clears the CloudFront cache and waits for it. CloudFront otherwise keeps files as long as their headers allow, and redirects `http://` to `https://`;
4. smoke-tests `/`, `/projects`, `/resume`, the journey index, `/spatialanalysis/` and the not-found page.

GitHub settings (Settings → Secrets and variables → Actions): variables `AWS_DEPLOY_ROLE_ARN`, `SITE_BUCKET`, `DISTRIBUTION_ID`; secret `PHOTO_PRIVACY_TOML`.

The bucket is private: only CloudFront can read it. A small CloudFront Function (`infra/terraform/functions/routes.js`) sends app routes like `/projects` to the app and folders to their `index.html`; a missing address gets the not-found page (`public/404.html`) with a 404.

**Resume download:** the download button on the Resume tab posts a password to `/api/resume`, where a small function checks it against a hash and sends the PDF from a private bucket. The PDF and the password are never in the repo; see [`infra/terraform/README.md`](infra/terraform/README.md#resume-download) to replace either.

After changing `spatialanalysis/` by hand, clear its cache so visitors don't wait up to a day for the new files: `aws cloudfront create-invalidation --distribution-id EDYJJ0B4WDLN7 --paths '/spatialanalysis/*'`.

**Infrastructure** (`infra/`): Terraform for the existing S3 bucket and CloudFront distribution (imported as they were) and the GitHub deploy role; IAM policies for the person running it. Setup and credentials (`aws login`, the `pittman-tf` profile): [`infra/terraform/README.md`](infra/terraform/README.md), [`infra/iam/README.md`](infra/iam/README.md); the analytics server: [`infra/analytics/README.md`](infra/analytics/README.md).

```bash
export AWS_PROFILE=pittman-tf     # after: aws login --profile pittman
npm run tf:plan                   # terraform plan, run in infra/terraform
npm run tf:apply                  # terraform apply
```

**Dependencies:** npm packages and GitHub Actions are pinned to exact versions (and actions to commits); `.npmrc` turns off packages' install scripts. Dependabot (`.github/dependabot.yml`) opens pull requests into `develop` for new versions once they've been out for a week (a month for major versions): npm weekly, with minor and patch updates grouped; GitHub Actions and the photo pipeline's Python packages (`scripts/photos/uv.lock`, see [`scripts/photos/README.md`](scripts/photos/README.md#tests-in-ci)) monthly.

**Releasing:** work on a feature branch (open a pull request if you want it tested before merging), merge to `develop` (tests run), then to `main` (tests, then deploy), and tag:

```bash
git checkout develop && git pull && git merge --no-ff feature/x && git push origin develop
git checkout main && git pull && git merge --no-ff develop -m "Release vX.Y.Z"
git tag -a vX.Y.Z -m "…" && git push origin main --follow-tags
```

## Tests

```bash
npm test                      # every suite, then a summary
npm test -- unit python       # only some suites
npm test -- --skip e2e        # all but some
npm run test:watch            # rerun unit and integration tests as you edit
npm run test:coverage         # unit + integration with coverage: a summary here, a report in coverage/index.html
```

| Suite | Command | What it covers |
|---|---|---|
| Unit | `npm run test:unit` | `tests/unit`: dates, career entries and URL ids, regions, journey colors and month math, extents, geo helpers, the camera math (trip pacing, destinations, tilt, smoothing, playback framing), the content schema |
| Integration | `npm run test:integration` | `tests/integration`: card panels, the sheet's bar, timeline (labels, month snapping, keys, play, reset), layer chips, routes, mounted with Vuetify; content and region scripts |
| Python | `npm run test:py` | `scripts/photos/tests`: masks, merging, trips, recurring places, filters, frozen years, `--year`, `--explain`, config validation and the privacy check, on a synthetic fixture |
| End-to-end | `npm run test:e2e` | `tests/e2e`: a production build in Chromium, desktop and phone: tabs, deep links, selection, layers, play (to the end), the reset button, trips, the sheet, no WebGL errors |

Coverage fails below set floors (`vitest.config.js`), so it can't quietly slip; CI keeps the HTML report as an artifact. The globe component needs WebGL, so it is covered by the browser tests instead.

First time only: `npx playwright install chromium` (or set `PW_CHROMIUM` to an installed Chrome). The e2e run is offline: a plain basemap and the synthetic journeys in `tests/e2e/fixtures/journeys`.

## Repository layout

```
content/            YAML and GeoJSON the site is built from
public/             static files; data/journeys/ is the generated travel data
src/                app: components/ (card, globe), lib/ (pure logic), state/, content/ (loader + schema)
scripts/photos/     Apple Photos → travel data (Python), privacy check, its tests
scripts/            content check, region builder, test runner
tests/              unit, integration, e2e
infra/              Terraform and IAM policies
```

## Versions

`v1-legacy` is the original Create React App site; `v2.x.x` the multi-page Vue site (its pages live on in the `v2.0.1` tag); `v3.x.x` the globe.
