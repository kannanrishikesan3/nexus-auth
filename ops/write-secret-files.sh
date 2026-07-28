#!/usr/bin/env bash
#
# Decrypts ops/secrets.enc.yaml into individual files under ops/secrets/.
#
# This is the bridge between the secrets manager and the app. The app reads NAME_FILE before NAME
# (config/secrets.ts), so the secret arrives as a file and never appears in an environment variable —
# which matters because env vars leak into crash dumps, child processes, `docker inspect` output and
# logging agents, none of which are places you want a signing key.
#
# Run at deploy, before `docker compose up`. Also works for local development.
#
#   ops/write-secret-files.sh
#   SOPS_AGE_KEY="AGE-SECRET-KEY-1..." ops/write-secret-files.sh    # CI

set -euo pipefail

OPS_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ENC_FILE="$OPS_DIR/secrets.enc.yaml"
OUT_DIR="$OPS_DIR/secrets"
KEY_FILE="${SOPS_AGE_KEY_FILE:-$OPS_DIR/age.key}"

command -v sops >/dev/null || { echo "FATAL: sops not on PATH" >&2; exit 1; }
[[ -f "$ENC_FILE" ]] || { echo "FATAL: $ENC_FILE not found. Run ops/secrets-init.sh first." >&2; exit 1; }

# CI supplies the identity inline; a host uses the key file. Nothing else is accepted, so a missing
# key fails here rather than producing empty secret files that the app would then boot on.
if [[ -z "${SOPS_AGE_KEY:-}" ]]; then
  [[ -f "$KEY_FILE" ]] || {
    echo "FATAL: no age key. Set SOPS_AGE_KEY, or place the key at $KEY_FILE." >&2
    exit 1
  }
  export SOPS_AGE_KEY_FILE="$KEY_FILE"
fi

mkdir -p "$OUT_DIR"
# 700 before anything is written: a world-readable directory holding a signing key, even briefly, is
# the whole problem restated.
chmod 700 "$OUT_DIR"

PLAINTEXT="$(sops --decrypt "$ENC_FILE")"

# Extracts one top-level YAML value, handling both scalars and the block scalars used for PEM keys.
# A tiny parser rather than a yq dependency — these files have exactly one level of nesting.
extract() {
  printf '%s\n' "$PLAINTEXT" | awk -v key="$1" '
    $0 ~ "^"key":" {
      # Block scalar (key: |) — collect the indented lines that follow.
      if ($0 ~ /:[[:space:]]*\|/) { inblock=1; indent=""; next }
      # Inline scalar — strip the key, surrounding quotes and trailing whitespace.
      line = $0; sub("^"key":[[:space:]]*", "", line)
      gsub(/^"|"$/, "", line); print line; exit
    }
    inblock {
      if ($0 ~ /^[^[:space:]]/) exit    # dedent to column 0 means the block ended

      # Measure the indent from the FIRST line of the block rather than assuming a width. sops
      # re-emits YAML with its own indentation (4 spaces, where this file was written with 2), so a
      # hardcoded strip leaves leading whitespace on every line — which produces a PEM that looks
      # right in a diff and fails to parse as a key.
      if (indent == "") { match($0, /^[[:space:]]+/); indent = substr($0, 1, RLENGTH) }
      sub("^"indent, ""); print
    }
  '
}

write_secret() {
  local key="$1" file="$OUT_DIR/$1"
  local value
  value="$(extract "$key")"
  if [[ -z "$value" ]]; then
    echo "FATAL: '$key' is missing or empty in $ENC_FILE" >&2
    exit 1
  fi
  printf '%s' "$value" > "$file"
  # Owner-read-only. Docker/Kubernetes secret mounts do the same thing for the same reason.
  chmod 400 "$file"
  echo "  wrote $file ($(wc -c < "$file") bytes)"
}

echo "decrypting into $OUT_DIR"
for key in jwt_private_key jwt_public_key encryption_key db_password db_root_password; do
  write_secret "$key"
done

# The signing key is the one secret whose corruption is silent — the app boots and then every token
# it issues is unverifiable. Cheap to check here, expensive to discover later.
if ! openssl rsa -in "$OUT_DIR/jwt_private_key" -noout -check >/dev/null 2>&1; then
  echo "FATAL: jwt_private_key did not decrypt to a valid RSA private key" >&2
  exit 1
fi
echo "  [ok] jwt_private_key is a valid RSA key"

cat <<EOF

Done. Point the app at these files:

  JWT_PRIVATE_KEY_FILE=$OUT_DIR/jwt_private_key
  JWT_PUBLIC_KEY_FILE=$OUT_DIR/jwt_public_key
  ENCRYPTION_KEY_FILE=$OUT_DIR/encryption_key
  DB_PASSWORD_FILE=$OUT_DIR/db_password

ops/docker-compose.prod.yml already mounts them as Docker secrets.
EOF
