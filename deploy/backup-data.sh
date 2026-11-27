#!/usr/bin/env sh
# Atomic backup for WISE² BLOCK WARZ persistent data volume (/app/data)
set -eu
DATA_DIR="${DATA_DIR:-./data}"
BACKUP_DIR="${BACKUP_DIR:-./backups}"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
mkdir -p "$BACKUP_DIR"
OUT="$BACKUP_DIR/blockwarz-data-$STAMP.tar.gz"
tar -czf "$OUT" -C "$DATA_DIR" .
echo "Backup saved to $OUT"
