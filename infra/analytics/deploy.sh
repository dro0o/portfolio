#!/bin/bash
# Copies the server files in this folder to the analytics server and (re)starts everything. Run from your
# Mac, from anywhere in the repo: infra/analytics/deploy.sh
# Leaves the server's own files alone: .env, backup.env and allowed-emails.txt (see README.md).
set -euo pipefail
host=ubuntu@analytics.pittman.dev
here=$(cd "$(dirname "$0")" && pwd)

# scp, not rsync: macOS's rsync doesn't support --chmod, so permissions are set on the server below
scp "$here"/compose.yml "$here"/Caddyfile "$here"/backup.sh \
  "$here"/umami-backup.service "$here"/umami-backup.timer "$host":/opt/umami/

ssh "$host" 'set -e
  cd /opt/umami
  chmod 644 compose.yml Caddyfile umami-backup.service umami-backup.timer
  chmod 755 backup.sh
  sudo install -m 644 /opt/umami/umami-backup.service /opt/umami/umami-backup.timer /etc/systemd/system/
  sudo systemctl daemon-reload
  sudo systemctl enable --now umami-backup.timer
  docker compose pull --quiet
  docker compose up -d --remove-orphans
  docker compose ps'
