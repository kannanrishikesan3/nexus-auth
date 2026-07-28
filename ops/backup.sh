#!/usr/bin/env bash
#
# Nexus Identity — database backup.
#
# WHY THIS IS THE SECOND-MOST IMPORTANT SCRIPT IN THE REPO
#
# Losing this database is not "restore from last week and apologise". Passkey private keys live on
# users' devices and their public halves live here — lose the row and that authenticator is
# unusable forever, with no reset flow, no email recovery, nothing. Same for TOTP seeds. A user
# whose only credential was a passkey is locked out permanently.
#
# So this runs on a schedule, and restore-drill.sh proves it actually works. An untested backup is
# a hope, not a control.
#
# Usage:
#   ops/backup.sh                      # uses backend/.env
#   BACKUP_DIR=/mnt/backups ops/backup.sh
#
# Cron (daily 02:15, log kept):
#   15 2 * * * /home/rishik/auth0/ops/backup.sh >> /var/log/nexus-backup.log 2>&1

set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ENV_FILE="${ENV_FILE:-$REPO_ROOT/backend/.env}"
BACKUP_DIR="${BACKUP_DIR:-$REPO_ROOT/../nexus-backups}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"

if [[ ! -f "$ENV_FILE" ]]; then
  echo "FATAL: no env file at $ENV_FILE" >&2
  exit 1
fi

# Read only the keys we need. Sourcing the whole file would execute anything in it and would also
# pull in secrets we have no business putting into this process's environment.
read_env() { grep -E "^$1=" "$ENV_FILE" | tail -1 | cut -d= -f2- | tr -d '"'"'"'\r'; }

DB_HOST="$(read_env DB_HOST)"; DB_HOST="${DB_HOST:-127.0.0.1}"
DB_PORT="$(read_env DB_PORT)"; DB_PORT="${DB_PORT:-3306}"
DB_NAME="$(read_env DB_NAME)"
DB_USER="$(read_env DB_USER)"
DB_PASSWORD="$(read_env DB_PASSWORD)"

if [[ -z "$DB_NAME" || -z "$DB_USER" ]]; then
  echo "FATAL: DB_NAME/DB_USER missing from $ENV_FILE" >&2
  exit 1
fi


# ---------------------------------------------------------------------------
# How we reach MySQL
# ---------------------------------------------------------------------------
# A local mysql client is the normal case, but plenty of deployments run MySQL only as a container and
# never install the client on the host — this script failing there would mean "we have no backups" for
# the least interesting possible reason. So: use the client if it exists, otherwise exec into the
# container. MYSQL_CONTAINER forces the container path.
MYSQL_CONTAINER="${MYSQL_CONTAINER:-}"
if [[ -z "$MYSQL_CONTAINER" ]] && ! command -v mysqldump >/dev/null 2>&1; then
  if command -v docker >/dev/null 2>&1; then
    # Pick the container publishing our DB port, so this keeps working when several MySQLs are running.
    MYSQL_CONTAINER="$(docker ps --format "{{.Names}}\t{{.Ports}}" 2>/dev/null | grep -E ":${DB_PORT}->" | head -1 | cut -f1)"
  fi
  if [[ -z "$MYSQL_CONTAINER" ]]; then
    echo "FATAL: no mysqldump on PATH and no MySQL container found publishing port $DB_PORT." >&2
    echo "       Install a mysql client, or set MYSQL_CONTAINER=<name>." >&2
    exit 1
  fi
  echo "using MySQL container: $MYSQL_CONTAINER"
fi

# Inside the container the server is local, so host/port are dropped — passing the published port
# there would try to reach the host from inside the container and fail.
run_mysqldump() {
  if [[ -n "$MYSQL_CONTAINER" ]]; then
    docker exec -e MYSQL_PWD="$DB_PASSWORD" "$MYSQL_CONTAINER" mysqldump --user="$DB_USER" "$@"
  else
    MYSQL_PWD="$DB_PASSWORD" mysqldump --host="$DB_HOST" --port="$DB_PORT" --user="$DB_USER" "$@"
  fi
}
run_mysql() {
  if [[ -n "$MYSQL_CONTAINER" ]]; then
    docker exec -i -e MYSQL_PWD="$DB_PASSWORD" "$MYSQL_CONTAINER" mysql --user="$DB_USER" "$@"
  else
    MYSQL_PWD="$DB_PASSWORD" mysql --host="$DB_HOST" --port="$DB_PORT" --user="$DB_USER" "$@"
  fi
}

mkdir -p "$BACKUP_DIR"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
TARGET="$BACKUP_DIR/nexus-$STAMP.sql.gz"

echo "[$(date -u +%FT%TZ)] backing up $DB_NAME -> $TARGET"

# --single-transaction: a consistent snapshot without locking writers out. Without it, a backup
#   taken during a login can capture a session row whose refresh token row is missing.
# --routines --triggers --events: schema is not only tables; a restore missing these is not a restore.
# MYSQL_PWD avoids the password appearing in `ps` output.
# Cleaned up on any failure: a leftover .partial in the backup directory is confusing at exactly the
# moment you are trying to find a good copy.
trap 'rm -f "$TARGET.partial"' EXIT

# --no-tablespaces: dumping tablespace metadata needs the PROCESS privilege, which an application
# user should not have and which managed MySQL (RDS, Cloud SQL) does not grant at all. Without it
# mysqldump prints an access-denied warning on every run — noise that trains you to ignore your
# backup job's output, which is exactly where a real failure would then hide.
run_mysqldump --single-transaction --quick --routines --triggers --events --no-tablespaces \
  --default-character-set=utf8mb4 "$DB_NAME" | gzip -9 > "$TARGET.partial"

# Renamed only once the dump has completed. A backup directory containing truncated files that look
# complete is how a restore fails at the worst possible moment.
mv "$TARGET.partial" "$TARGET"

# Checksum, so a silently corrupted file (bad disk, interrupted copy to off-site storage) is
# detectable before you are relying on it.
sha256sum "$TARGET" > "$TARGET.sha256"

SIZE="$(du -h "$TARGET" | cut -f1)"
echo "[$(date -u +%FT%TZ)] wrote $SIZE"

# A dump far smaller than the previous one usually means the database was empty, pointed somewhere
# unexpected, or the dump aborted early. Cheap sanity check, loud failure.
PREVIOUS="$(find "$BACKUP_DIR" -name 'nexus-*.sql.gz' -not -name "$(basename "$TARGET")" -printf '%T@ %p\n' 2>/dev/null | sort -rn | head -1 | cut -d' ' -f2-)"
if [[ -n "$PREVIOUS" ]]; then
  NEW_BYTES="$(stat -c%s "$TARGET")"
  OLD_BYTES="$(stat -c%s "$PREVIOUS")"
  if (( NEW_BYTES * 2 < OLD_BYTES )); then
    echo "WARNING: this backup ($NEW_BYTES B) is less than half the previous one ($OLD_BYTES B). Investigate before trusting it." >&2
  fi
fi

# Retention. Applied last, so a failed dump above never deletes a good older copy.
DELETED="$(find "$BACKUP_DIR" -name 'nexus-*.sql.gz*' -mtime "+$RETENTION_DAYS" -print -delete | wc -l)"
[[ "$DELETED" -gt 0 ]] && echo "pruned $DELETED file(s) older than $RETENTION_DAYS days"

echo "[$(date -u +%FT%TZ)] done"
echo
echo "REMINDER: this file is on the same machine as the database it came from."
echo "A backup that dies with its host is not a backup — copy it off-site (S3, B2, rsync)."
