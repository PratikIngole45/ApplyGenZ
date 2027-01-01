#!/usr/bin/env bash
set -euo pipefail

# Daily PostgreSQL backup script for ApplyGenZ
# Usage: DATABASE_URL=postgresql://... ./infra/backup_db.sh
# Restore test: pg_restore --clean --if-exists -d "$TEST_DATABASE_URL" backups/applygenz_YYYYMMDD_HHMMSS.dump

BACKUP_DIR="${BACKUP_DIR:-./backups}"
mkdir -p "$BACKUP_DIR"
STAMP="$(date -u +%Y%m%d_%H%M%S)"
OUT_FILE="$BACKUP_DIR/applygenz_${STAMP}.dump"

if [ -z "${DATABASE_URL:-}" ]; then
  echo "ERROR: DATABASE_URL is not set."
  exit 1
fi

pg_dump --format=custom --no-owner --no-privileges "$DATABASE_URL" -f "$OUT_FILE"
echo "Backup created: $OUT_FILE"

# Retain last 14 daily backups
find "$BACKUP_DIR" -name "applygenz_*.dump" -type f -mtime +14 -delete
