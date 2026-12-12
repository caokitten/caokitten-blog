#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
test -f .env || { echo '请先按 .env.example 配置 .env';exit 1; }
chmod 600 .env
mkdir -p data backups caddy
chown 1000:1000 data backups
chmod 700 data backups
docker compose build app
docker compose up -d --wait
