# Analytics server (analytics.pittman.dev)

Self-hosted [Umami](https://umami.is) on one Lightsail server (1 GB), with everything in Docker:

```
visitor on pittman.dev --/t/s.js, /t/e--> CloudFront --> Caddy --> Umami --> Postgres
you --> analytics.pittman.dev --> Caddy --> oauth2-proxy (Google sign-in) --> Umami (its own login)
```

| File | What it is |
|---|---|
| `compose.yml` | the four containers; only Caddy is reachable from outside |
| `Caddyfile` | HTTPS, the two public tracking paths, everything else behind Google sign-in |
| `first-boot.sh` | runs once when Lightsail creates the server: Docker, the AWS CLI, swap, the server's own secrets |
| `deploy.sh` | copies these files to the server and (re)starts it; run it after changing any of them |
| `backup.sh`, `umami-backup.*` | the nightly database backup to S3 |

On the site side: `src/lib/analytics.js` adds the tracking script on the live site only and lists the named events; the website ID is in `content/site.yml` (`analytics`). CloudFront sends `pittman.dev/t/*` here (`infra/terraform/site.tf`), adding the visitor's address on the way (`infra/terraform/functions/viewer-ip.js`), so tracking stays on the site's own address.

The server, its firewall, the DNS record and the backup bucket are in `infra/terraform/analytics.tf`. Run Terraform with all three Terraform policies attached ([`../terraform/README.md`](../terraform/README.md)).

These stay on the server only, never in git or Terraform: `/opt/umami/.env` (made at first boot, plus the Google client ID and secret), `/opt/umami/backup.env` (the backup user's access key) and `/opt/umami/allowed-emails.txt` (who may sign in).

## First setup

1. **SSH key.** `ls ~/.ssh/id_ed25519.pub`; if it's missing, `ssh-keygen -t ed25519`.
2. **Where SSH is allowed from.** In `infra/terraform/terraform.tfvars` (git-ignored), with your current address from `curl -s https://checkip.amazonaws.com`:
   ```hcl
   ssh_from = ["203.0.113.7/32"]
   ```
   When your address changes, update it and `npm run tf:apply` again. The Lightsail console's browser SSH always works.
3. **Create it.** `npm run tf:plan`, then `npm run tf:apply`, from the repo root. First boot takes a few minutes; it's done when `ssh ubuntu@analytics.pittman.dev 'tail -1 /var/log/cloud-init-output.log'` reports "finished".
4. **Who can sign in, and the Google client.** On the server (`ssh ubuntu@analytics.pittman.dev`):
   ```bash
   echo 'you@gmail.com' > /opt/umami/allowed-emails.txt
   nano /opt/umami/.env   # fill in OAUTH2_PROXY_CLIENT_ID and OAUTH2_PROXY_CLIENT_SECRET
   ```
5. **The backup key.** As root in the IAM console: user `pittman-analytics-backup` → Security credentials → Create access key ("Application running outside AWS"). On the server:
   ```bash
   install -m 600 /dev/null /opt/umami/backup.env
   nano /opt/umami/backup.env   # two lines: AWS_ACCESS_KEY_ID=... and AWS_SECRET_ACCESS_KEY=...
   ```
6. **Start it.** From your Mac, in the repo: `npm run analytics:deploy` (or `infra/analytics/deploy.sh`).
7. **Sign in.** Open https://analytics.pittman.dev: Google first, then Umami's login, which starts as `admin` / `umami`. Change that password right away (Settings → Profile), then add the website `pittman.dev` and note its website ID for the site.
8. **Check the backup.** `ssh ubuntu@analytics.pittman.dev 'sudo systemctl start umami-backup && journalctl -u umami-backup -n 3'` should end with "backup: uploaded … bytes".

## Updating

Change an image version in `compose.yml` (Dependabot proposes these), commit, then `npm run analytics:deploy`. Postgres stays on 17: a new major version needs a dump and restore, not just a new image.

## Restoring

If the server is lost: rebuild it (`npm run tf:apply`; remove `prevent_destroy` in `analytics.tf` first if it has to be destroyed), repeat setup steps 4–6, then load the newest backup:

```bash
aws s3 cp s3://pittman-analytics-backup-211125600097/umami/umami.dump /tmp/umami.dump   # from your Mac
scp /tmp/umami.dump ubuntu@analytics.pittman.dev:/tmp/
ssh ubuntu@analytics.pittman.dev 'cd /opt/umami && docker compose stop umami &&
  docker compose exec -T db pg_restore -U umami -d umami --clean --if-exists < /tmp/umami.dump &&
  docker compose start umami && rm /tmp/umami.dump'
```

For an older night, list the versions and download the one you want in place of the first line:

```bash
aws s3api list-object-versions --bucket pittman-analytics-backup-211125600097 --prefix umami/ \
  --query 'Versions[].[LastModified,VersionId]' --output table
aws s3api get-object --bucket pittman-analytics-backup-211125600097 --key umami/umami.dump \
  --version-id <VersionId> /tmp/umami.dump
```
