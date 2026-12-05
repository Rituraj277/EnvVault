#!/usr/bin/env bash
# Produce a recipient-encrypted PostgreSQL archive; never write an unencrypted dump.
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."
: "${ENVVAULT_BACKUP_RECIPIENT:?Set an age public recipient (age1...)}"
command -v age >/dev/null || { echo 'age is required.' >&2; exit 1; }
command -v docker >/dev/null || { echo 'Docker Compose is required.' >&2; exit 1; }
backup_dir="${ENVVAULT_BACKUP_DIR:-backups}"
mkdir -p -- "$backup_dir"
stamp="$(date -u +%Y%m%dT%H%M%SZ)"
tmp="$(mktemp "$backup_dir/.envvault-$stamp.XXXXXXXX")"
trap 'rm -f -- "$tmp"' EXIT
# pipefail prevents a failed database dump from being accepted as a successful backup.
docker compose exec -T db pg_dump -U envvault -d envvault -Fc | age -r "$ENVVAULT_BACKUP_RECIPIENT" > "$tmp"
final="$backup_dir/envvault-$stamp-${tmp##*.}.dump.age"
mv -- "$tmp" "$final"
printf 'Encrypted backup: %s\n' "$final"
