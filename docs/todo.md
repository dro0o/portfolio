# To do

Work that's been identified but not done yet, roughly in the order to tackle it.

## Planned

Nothing right now.

## Recurring

### Site

- **Each spring (around April):** finalize the year before: `npm run journeys`, then `npm run journeys:check`, commit, deploy. In April 2027 that finalizes 2026; in April 2028, 2027.
- **Yearly, or after big trips:** refresh the travel data the same way.
- **When adding a mask:** the `PHOTO_PRIVACY_TOML` secret is an exact copy of `scripts/photos/config.local.toml`. Edit the file, then replace the whole secret with it: `pbcopy < scripts/photos/config.local.toml`, paste over the secret on GitHub (Settings → Secrets and variables → Actions).
- **Terraform changes:** `plan` and `apply` read every resource, so attach all three Terraform policies (`bootstrap`, `resume`, `analytics`) to `andrew-cli`, run `npm run tf:plan` and `npm run tf:apply` from the repo root, then detach them ([`infra/iam/README.md`](../infra/iam/README.md)).

- **Dependabot security updates** go straight to `main` (GitHub sends those to the default branch, whatever `dependabot.yml` says). After merging one, bring `develop` level: `git checkout develop && git merge --ff-only main && git push`.

### Links to hand out

Every link to the site that goes somewhere public carries a source, so Umami can tell where visits came from. Same spelling every time (lowercase, no spaces).

| Where | Link |
|---|---|
| LinkedIn profile | `https://pittman.dev/?utm_source=linkedin` |
| GitHub profile | `https://pittman.dev/?utm_source=github` |
| Resume PDF | `https://pittman.dev/?utm_source=resume` |
| Email signature | `https://pittman.dev/?utm_source=email` |
| A job application | `https://pittman.dev/?utm_source=application&utm_campaign=<company>`, e.g. `utm_campaign=acme` |
| A client pitch | `https://pittman.dev/?utm_source=pitch&utm_campaign=<client>` |

A deep link works too: `https://pittman.dev/projects?utm_source=linkedin`.

**Reading them in Umami** (analytics.pittman.dev → pittman.dev):

- **Which sources bring visits:** the UTM report (Reports or Insights → UTM) breaks visits down by `utm_source` and `utm_campaign` for a date range. Visits with no source are typed-in addresses or untagged links.
- **What one source's visitors did:** on the website's overview, add a filter for the source (e.g. `utm_source` is `linkedin`). Every panel then shows only those visits: pages, countries and cities, devices, and the events (`resume-open`, `contact`, `project-link`, …).
- **One application:** filter by `utm_campaign` (e.g. `acme`). A visit, especially with `resume-open` or `contact`, means someone there looked; its city and time can help time a follow-up.
- **Every few weeks while job hunting:** check the UTM report for the last 30 days: which sources send visitors who open the resume or a contact link, and which send none.

### Analytics (analytics.pittman.dev)

Full setup, updating and restoring: [`infra/analytics/README.md`](../infra/analytics/README.md). All commands below run from the Mac, in the repo.

**Monthly (~10 min)**

- **Image updates:** Dependabot opens pull requests against `infra/analytics/compose.yml` early each month. CI runs on them, but nothing in CI runs the server's images, so a green check doesn't test them. Merge into `develop`, run `npm run analytics:deploy`, then check: all four containers "Up" (the Health command below), analytics.pittman.dev signs in, and a visit from another browser shows in Realtime. If something broke, revert the version in `compose.yml` and deploy again.
- **Backups ran:** the newest versions should be from the last few nights, each around 10:17 UTC (checked on March 5, the list should start with March 5, 4, 3, …):
  ```bash
  aws s3api list-object-versions --bucket pittman-analytics-backup-211125600097 --prefix umami/ \
    --query 'Versions[:5].[LastModified,Size]' --output table
  ```
  The `pittman-terraform-analytics` policy (or root) is needed to read the bucket.
- **Health:** space, memory and the containers:
  ```bash
  ssh ubuntu@analytics.pittman.dev 'df -h / | tail -1; free -h | head -2; cd /opt/umami && docker compose ps'
  ```
  Disk under 80% and all four containers "Up" (Postgres "healthy").
- **Pending reboot:** Ubuntu installs security updates by itself; some need a restart:
  ```bash
  ssh ubuntu@analytics.pittman.dev 'test -f /var/run/reboot-required && echo "reboot needed" || echo ok'
  ssh ubuntu@analytics.pittman.dev 'sudo reboot'   # only if needed; everything starts again by itself
  ```

**Yearly**

- **Rotate the backup key:** IAM (as root) → `pittman-analytics-backup` → create a new access key; put it in `/opt/umami/backup.env` on the server; run a backup by hand (below) to confirm; then deactivate and delete the old key.
- **Practice a restore:** follow "Restoring" in [`infra/analytics/README.md`](../infra/analytics/README.md#restoring) on a copy, or at least download the newest backup and check it opens: `pg_restore --list umami.dump | head`.
- **Postgres major version:** Dependabot skips these on purpose. Moving up (e.g. 17 → 18) means a dump, a new image and a restore; plan it rather than letting it happen.

**When something's off**

| Symptom | Check | Usual fix |
|---|---|---|
| No new visits in Umami | `curl -s https://pittman.dev/t/s.js \| head -c 80` returns JavaScript | If not: the server or containers are down (next rows). If it does: an ad blocker on the visiting browser, or a deploy without `content/site.yml`'s `analytics` block |
| analytics.pittman.dev doesn't load | `ssh ubuntu@analytics.pittman.dev 'cd /opt/umami && docker compose ps'` | A container not "Up": `npm run analytics:deploy` restarts everything. Logs: `docker compose logs --tail 50 <name>` |
| SSH times out | the Mac's address changed | `curl -s https://checkip.amazonaws.com`, update `ssh_from` in `infra/terraform/terraform.tfvars`, `npm run tf:apply`. Meanwhile: Lightsail console → the instance → Connect (browser SSH) |
| Server unreachable entirely | Lightsail console → the instance's status and metrics | Reboot it from the console; containers start by themselves |
| Google sign-in refused | the account is `andrew@pittman.dev`, listed in `/opt/umami/allowed-emails.txt` and allowed by the Google consent screen | Fix the list on the server, then `docker compose restart oauth2-proxy` |
| Certificate error | `docker compose logs caddy` | Caddy renews by itself; usually DNS or port 80/443 blocked. `analytics.pittman.dev` must point at the static IP (`terraform -chdir=infra/terraform output analytics_ip`) |
| Backup failed | `ssh ubuntu@analytics.pittman.dev 'journalctl -u umami-backup -n 20 --no-pager'` | An empty dump means Postgres was down; access denied means the key in `backup.env` was deleted or deactivated |
| Disk filling up | `ssh ubuntu@analytics.pittman.dev 'docker system df'` | `docker image prune -f` removes old images left after updates |

Run a backup by hand: `ssh ubuntu@analytics.pittman.dev 'sudo systemctl start umami-backup && journalctl -u umami-backup -n 3 --no-pager'`.

# Feature ideas

Not planned yet.

- **Live wildfire risk map.** The Berkeley capstone (California wildfire risk modeling) as an interactive map project on the site, on the same MapLibre/deck.gl stack as the globe.
- **"Work with me" section for solo work.** A short page or panel listing the geospatial and data work on offer, with a contact link tracked as an Umami event to show which visitors move from projects to getting in touch.
