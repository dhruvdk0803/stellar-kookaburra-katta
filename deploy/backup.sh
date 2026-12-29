#!/usr/bin/env bash
# Daily copy of the database and photos, kept in /opt/katta/backups.
# Restore: docker compose exec -T db pg_restore -U katta -d katta --clean --if-exists < backups/FILE
set -euo pipefail
cd /opt/katta
umask 077
mkdir -p backups/media
file="backups/katta-$(date +%Y%m%d-%H%M).dump"
docker compose exec -T db pg_dump -U katta -d katta -Fc > "$file.part"
# A backup that can't be read is worse than none, so it is opened before it counts.
docker compose exec -T db pg_restore --list < "$file.part" | grep -q 'TABLE DATA public products'
mv "$file.part" "$file"
# Photos never change once saved, so only new ones are copied.
cp -ru data/media/. backups/media/
find backups -maxdepth 1 -name 'katta-*.dump' -mtime +14 -delete
rm -f backups/*.part
echo "katta-backup: saved $file ($(du -h "$file" | cut -f1)), photos $(du -sh backups/media | cut -f1)"
