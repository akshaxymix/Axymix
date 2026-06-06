#!/usr/bin/env bash
# Manual database backup — runs pg_dump inside the postgres container.
# Usage:  ./scripts/backup-db.sh
# Output: /opt/axymix/backups/manual/axymix_<timestamp>.sql.gz
#
# Requires: docker, the axymix-postgres container to be running.

set -euo pipefail

CONTAINER="axymix-postgres"
BACKUP_DIR="/opt/axymix/backups/manual"
TIMESTAMP=$(date +"%Y%m%d_%H%M%S")
FILENAME="axymix_${TIMESTAMP}.sql.gz"
DEST="${BACKUP_DIR}/${FILENAME}"

# Load credentials from .env.docker if available
if [[ -f "$(dirname "$0")/../.env.docker" ]]; then
  # shellcheck disable=SC1091
  source <(grep -E '^POSTGRES_(USER|PASSWORD)=' "$(dirname "$0")/../.env.docker")
fi

POSTGRES_USER="${POSTGRES_USER:-axymix}"
POSTGRES_PASSWORD="${POSTGRES_PASSWORD:-}"

mkdir -p "$BACKUP_DIR"

echo "→ Backing up axymix_platform to ${DEST}..."

docker exec -e PGPASSWORD="$POSTGRES_PASSWORD" "$CONTAINER" \
  pg_dump -U "$POSTGRES_USER" -d axymix_platform --no-owner --no-privileges \
  | gzip > "$DEST"

SIZE=$(du -sh "$DEST" | cut -f1)
echo "✓ Backup complete: ${DEST} (${SIZE})"

# Keep only the 10 most recent manual backups
ls -t "${BACKUP_DIR}"/axymix_*.sql.gz 2>/dev/null | tail -n +11 | xargs -r rm --
echo "✓ Old manual backups pruned (keeping 10)"
