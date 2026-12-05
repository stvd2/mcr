#!/usr/bin/env bash
set -euo pipefail
umask 077
: "${PGDATABASE:?Set PGDATABASE}"
: "${PGUSER:?Set PGUSER}"
: "${WASL_BACKUP_DIR:?Set a private backup directory}"
mkdir -p -- "$WASL_BACKUP_DIR"
stamp=$(date -u +%Y%m%dT%H%M%SZ)
tmp=$(mktemp "$WASL_BACKUP_DIR/.wasl-XXXXXX")
trap 'rm -f -- "$tmp"' EXIT
pg_dump --format=custom --no-password --file="$tmp"
pg_restore --list "$tmp" >/dev/null
mv -- "$tmp" "$WASL_BACKUP_DIR/wasl-$stamp.dump"
printf 'Backup created: %s\n' "$stamp"
