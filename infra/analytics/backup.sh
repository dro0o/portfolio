#!/bin/bash
# Nightly (umami-backup.timer): dump the Umami database and upload it to the backup bucket. The bucket keeps
# every upload as a version for 30 days (infra/terraform/analytics.tf), and the key in backup.env can only
# upload, so a bad night never replaces a good backup.
set -euo pipefail
cd /opt/umami
source /opt/umami/backup.env # AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY (the pittman-analytics-backup user)
export AWS_ACCESS_KEY_ID AWS_SECRET_ACCESS_KEY AWS_DEFAULT_REGION=us-east-1

dump=$(mktemp /tmp/umami-XXXXXX.dump)
trap 'rm -f "$dump"' EXIT

# upload only a dump that finished and isn't empty
docker compose exec -T db pg_dump -U umami -d umami --format=custom > "$dump"
if [ ! -s "$dump" ]; then
  echo "backup: the dump is empty, not uploading" >&2
  exit 1
fi
/snap/bin/aws s3 cp "$dump" s3://pittman-analytics-backup-211125600097/umami/umami.dump --only-show-errors
echo "backup: uploaded $(stat -c %s "$dump") bytes"
