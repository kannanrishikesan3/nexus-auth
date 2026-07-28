#!/usr/bin/env bash
#
# Nexus Identity — restore drill.
#
# THE MOST IMPORTANT SCRIPT IN THE REPO, and the one everybody skips.
#
# Backups fail silently. The dump excludes a table nobody noticed, the file is truncated, the
# character set mangles emails, the credentials rotated three months ago and the cron job has been
# erroring into a log nobody reads. You discover all of this at the exact moment you cannot afford
# to — because until you have actually restored one, you do not have a backup, you have a file.
#
# So this restores the newest backup into a scratch database, checks the tables that matter, and
# throws the scratch database away. Runs unattended. Failing loudly here on a Tuesday costs nothing.
#
# Usage:
#   ops/restore-drill.sh                     # newest backup
#   ops/restore-drill.sh /path/to/dump.sql.gz
#
# Cron (weekly, Sunday 03:30):
#   30 3 * * 0 /home/rishik/auth0/ops/restore-drill.sh >> /var/log/nexus-restore-drill.log 2>&1

set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ENV_FILE="${ENV_FILE:-$REPO_ROOT/backend/.env}"
BACKUP_DIR="${BACKUP_DIR:-$REPO_ROOT/../nexus-backups}"

read_env() { grep -E "^$1=" "$ENV_FILE" | tail -1 | cut -d= -f2- | tr -d '"'"'"'\r'; }

DB_HOST="$(read_env DB_HOST)"; DB_HOST="${DB_HOST:-127.0.0.1}"
DB_PORT="$(read_env DB_PORT)"; DB_PORT="${DB_PORT:-3306}"
DB_USER="$(read_env DB_USER)"
DB_PASSWORD="$(read_env DB_PASSWORD)"
SOURCE_DB="$(read_env DB_NAME)"

# A drill needs CREATE DATABASE, which the application user must NOT have — an app that can create and
# drop databases is a much bigger problem than a missing drill. So this takes separate administrative
# credentials, and says so loudly rather than silently skipping the check.
#
# RESTORE_DB_USER / RESTORE_DB_PASSWORD, or in production a dedicated backup-operator account with
# exactly CREATE, DROP, SELECT, INSERT on a scratch schema and SELECT on the live one.
RESTORE_DB_USER="${RESTORE_DB_USER:-}"
RESTORE_DB_PASSWORD="${RESTORE_DB_PASSWORD:-}"
if [[ -z "$RESTORE_DB_USER" ]]; then
  echo "FATAL: set RESTORE_DB_USER and RESTORE_DB_PASSWORD." >&2
  echo "       The application user cannot CREATE DATABASE, and should not be able to." >&2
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
run_mysql_as() {
  local user="$1" password="$2"; shift 2
  if [[ -n "$MYSQL_CONTAINER" ]]; then
    docker exec -i -e MYSQL_PWD="$password" "$MYSQL_CONTAINER" mysql --user="$user" "$@"
  else
    MYSQL_PWD="$password" mysql --host="$DB_HOST" --port="$DB_PORT" --user="$user" "$@"
  fi
}

DUMP="${1:-}"
if [[ -z "$DUMP" ]]; then
  DUMP="$(find "$BACKUP_DIR" -name 'nexus-*.sql.gz' -printf '%T@ %p\n' 2>/dev/null | sort -rn | head -1 | cut -d' ' -f2-)"
fi
if [[ -z "$DUMP" || ! -f "$DUMP" ]]; then
  echo "FATAL: no backup found (looked in $BACKUP_DIR)" >&2
  exit 1
fi

# A scratch name that could never be mistaken for the real database. Everything below writes only
# here, and it is dropped on exit — including on failure, so a drill never leaves debris behind.
SCRATCH="nexus_restore_drill_$$"
# Every connection this script makes is administrative — see the note above.
mysql_do() { run_mysql_as "$RESTORE_DB_USER" "$RESTORE_DB_PASSWORD" "$@"; }
cleanup() { mysql_do -e "DROP DATABASE IF EXISTS \`$SCRATCH\`;" >/dev/null 2>&1 || true; }
trap cleanup EXIT

echo "=== Nexus restore drill — $(date -u +%FT%TZ) ==="
echo "backup: $DUMP"

# 1. Integrity, before spending time on a restore.
if [[ -f "$DUMP.sha256" ]]; then
  if (cd "$(dirname "$DUMP")" && sha256sum -c "$(basename "$DUMP").sha256" >/dev/null 2>&1); then
    echo "  [ok]   checksum matches"
  else
    echo "  [FAIL] checksum MISMATCH — this file is corrupt" >&2
    exit 1
  fi
else
  echo "  [warn] no .sha256 alongside this dump"
fi

if ! gzip -t "$DUMP" 2>/dev/null; then
  echo "  [FAIL] gzip reports the archive is damaged" >&2
  exit 1
fi
echo "  [ok]   archive decompresses"

# 2. Restore into scratch.
echo "  ...    restoring into $SCRATCH"
mysql_do -e "DROP DATABASE IF EXISTS \`$SCRATCH\`; CREATE DATABASE \`$SCRATCH\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
gunzip -c "$DUMP" | mysql_do "$SCRATCH"
echo "  [ok]   restore completed without error"

# 3. Verify the tables whose loss would be unrecoverable. Existence is not enough — an empty
#    users table restores perfectly and is still a catastrophe.
FAILURES=0
check_populated() {
  local table="$1" min="${2:-1}"
  local count
  count="$(mysql_do -N -B -e "SELECT COUNT(*) FROM \`$SCRATCH\`.\`$table\`;" 2>/dev/null || echo "ERROR")"
  if [[ "$count" == "ERROR" ]]; then
    echo "  [FAIL] $table is MISSING from the backup" >&2
    FAILURES=$((FAILURES + 1))
  elif (( count < min )); then
    echo "  [FAIL] $table restored with $count rows (expected >= $min)" >&2
    FAILURES=$((FAILURES + 1))
  else
    echo "  [ok]   $table: $count rows"
  fi
}

# Irreplaceable if lost: accounts, and the credentials that cannot be re-derived or reset.
check_populated users
check_populated organizations
check_populated roles
check_populated permissions
check_populated role_permissions

# These may legitimately be empty on a young install, so only their absence is a failure.
for table in webauthn_credentials mfa_secrets applications sessions refresh_tokens audit_logs password_policies session_policies auth_settings; do
  check_populated "$table" 0
done

# 4. Row counts against the live database, so we catch a dump that is simply stale.
if [[ -n "$SOURCE_DB" ]]; then
  LIVE="$(mysql_do -N -B -e "SELECT COUNT(*) FROM \`$SOURCE_DB\`.users;" 2>/dev/null || echo "")"
  RESTORED="$(mysql_do -N -B -e "SELECT COUNT(*) FROM \`$SCRATCH\`.users;" 2>/dev/null || echo "")"
  if [[ -n "$LIVE" && -n "$RESTORED" ]]; then
    echo "  [info] users — live: $LIVE, in backup: $RESTORED"
    if (( RESTORED < LIVE / 2 )); then
      echo "  [FAIL] the backup holds less than half the live users — it is stale or truncated" >&2
      FAILURES=$((FAILURES + 1))
    fi
  fi
fi

# 5. A real credential must survive the round trip. A password hash mangled by a character-set
#    mismatch restores "successfully" and then rejects every login — the failure mode that looks
#    like a working restore right up to the point users try to sign in.
HASH_OK="$(mysql_do -N -B -e "SELECT COUNT(*) FROM \`$SCRATCH\`.users WHERE password_hash LIKE '\$argon2id\$%';" 2>/dev/null || echo 0)"
if (( HASH_OK > 0 )); then
  echo "  [ok]   $HASH_OK Argon2id password hashes intact"
else
  echo "  [warn] no recognisable Argon2id hashes found (fine if every account is passkey-only)"
fi

echo
if (( FAILURES > 0 )); then
  echo "=== DRILL FAILED: $FAILURES problem(s). This backup would NOT save you. ===" >&2
  exit 1
fi
echo "=== DRILL PASSED — this backup restores cleanly and completely. ==="
