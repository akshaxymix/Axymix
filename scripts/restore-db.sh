#!/usr/bin/env bash
# Restore a database backup.
# Usage:  ./scripts/restore-db.sh <path-to-backup.sql.gz>
# Example: ./scripts/restore-db.sh /opt/axymix/backups/manual/axymix_20260520_020000.sql.gz
#
# WARNING: This DROPS and recreates the axymix_platform database.
# Stop the gateway and logistics-service before running.

set -euo pipefail

BACKUP_FILE="${1:-}"
CONTAINER="axymix-postgres"

if [[ -z "$BACKUP_FILE" ]]; then
  echo "Usage: $0 <path-to-backup.sql.gz>"
  echo ""
  echo "Available backups:"
  ls -lht /opt/axymix/backups/**/*.sql.gz 2>/dev/null || echo "  (none found in /opt/axymix/backups)"
  exit 1
fi

if [[ ! -f "$BACKUP_FILE" ]]; then
  echo "Error: file not found: $BACKUP_FILE"
  exit 1
fi

# Load credentials
if [[ -f "$(dirname "$0")/../.env.docker" ]]; then
  source <(grep -E '^POSTGRES_(USER|PASSWORD)=' "$(dirname "$0")/../.env.docker")
fi

POSTGRES_USER="${POSTGRES_USER:-axymix}"
POSTGRES_PASSWORD="${POSTGRES_PASSWORD:-}"

echo "⚠️  WARNING: This will DESTROY and replace axymix_platform with the backup."
echo "   Backup file: $BACKUP_FILE"
echo "   Make sure the gateway and logistics-service are stopped first."
echo ""
read -r -p "Type YES to continue: " confirm
[[ "$confirm" == "YES" ]] || { echo "Aborted."; exit 1; }

echo "→ Dropping and recreating axymix_platform..."
docker exec -e PGPASSWORD="$POSTGRES_PASSWORD" "$CONTAINER" \
  psql -U "$POSTGRES_USER" -d postgres -c \
  "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname='axymix_platform' AND pid <> pg_backend_pid();" \
  > /dev/null

docker exec -e PGPASSWORD="$POSTGRES_PASSWORD" "$CONTAINER" \
  psql -U "$POSTGRES_USER" -d postgres \
  -c "DROP DATABASE IF EXISTS axymix_platform;" \
  -c "CREATE DATABASE axymix_platform OWNER $POSTGRES_USER;"

echo "→ Restoring from ${BACKUP_FILE}..."
gunzip -c "$BACKUP_FILE" | docker exec -i -e PGPASSWORD="$POSTGRES_PASSWORD" "$CONTAINER" \
  psql -U "$POSTGRES_USER" -d axymix_platform -q

echo "✓ Restore complete. Start services with: docker compose -f docker-compose.prod.yml up -d"
