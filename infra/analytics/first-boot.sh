#!/bin/sh
# Runs once, as root, when Lightsail first creates the analytics server (user_data in
# infra/terraform/analytics.tf). Its output is in /var/log/cloud-init-output.log on the server.
# Installs Docker and the AWS CLI, adds swap, and makes the server's own secrets. deploy.sh does the rest.
# Plain sh, not bash: Lightsail puts its own lines ahead of this script, so the first line isn't used.
set -eu

# 1 GB of memory is enough day to day; swap covers startup and upgrades
fallocate -l 2G /swapfile
chmod 600 /swapfile
mkswap /swapfile
swapon /swapfile
echo '/swapfile none swap sw 0 0' >> /etc/fstab

export DEBIAN_FRONTEND=noninteractive
apt-get update
apt-get install -y docker.io docker-compose-v2
usermod -aG docker ubuntu
systemctl enable --now docker
snap install aws-cli --classic

# secrets that never leave this server; the Google client ID and secret get added by hand (README.md)
install -d -o ubuntu -g ubuntu -m 750 /opt/umami
umask 077
cat > /opt/umami/.env <<SECRETS
POSTGRES_PASSWORD=$(openssl rand -hex 24)
APP_SECRET=$(openssl rand -hex 32)
TWO_FACTOR_ENCRYPTION_KEY=$(openssl rand -hex 32)
OAUTH2_PROXY_COOKIE_SECRET=$(openssl rand -base64 32 | tr -- '+/' '-_')
OAUTH2_PROXY_CLIENT_ID=
OAUTH2_PROXY_CLIENT_SECRET=
SECRETS
chown ubuntu:ubuntu /opt/umami/.env
