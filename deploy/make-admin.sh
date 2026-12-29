#!/usr/bin/env bash
# Gives an existing account access to the admin panel: ./make-admin.sh name@example.com
set -euo pipefail
cd /opt/katta
[ $# = 1 ] || { echo "Usage: ./make-admin.sh name@example.com"; exit 1; }
docker compose exec -T db psql -U katta -d katta -qAt -v email="$1" <<'SQL' | grep . || { echo "No account uses $1. Register on the website first."; exit 1; }
UPDATE users SET role = 'admin' WHERE email = lower(:'email') RETURNING email || ' is now an admin';
SQL
