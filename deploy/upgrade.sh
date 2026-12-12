#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
docker compose exec -T app node cli/server.ts <<'EOF'
{"cmd":"backup create","args":[]}
EOF
docker compose build app
docker compose up -d --wait
