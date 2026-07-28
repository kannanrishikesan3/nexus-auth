#!/usr/bin/env bash
#
# One-time setup of the secrets manager: SOPS + age.
#
# WHY SOPS + AGE RATHER THAN A VAULT SERVER
#
# Both are free and open source. The difference is that this one has no server, which matters here
# specifically: a vault the app must reach in order to boot is one more component that can take every
# tenant's login offline at once. Availability is already the biggest risk in this system, so a
# secrets manager that adds a runtime dependency would be solving one problem by creating a worse one.
#
# What you get instead:
#   * Secrets encrypted at rest, committed to git — no ".env on a laptop" and no leaked repo problem
#   * Per-secret git history: who changed which secret, when
#   * Decrypted to files at deploy, which is what the app already reads (see config/secrets.ts)
#   * age keys, not GPG: one line to generate, one file to hold, no keyring to maintain
#
# When to graduate to a server (OpenBao, Infisical): when you need dynamic short-lived database
# credentials, or per-secret access audit across a team. Even then, run its agent in TEMPLATE-TO-FILE
# mode so the app still reads files and never queries a vault on the boot path. Nothing in the
# application changes.
#
# Run once:  ops/secrets-init.sh

set -euo pipefail

OPS_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$OPS_DIR/.." && pwd)"
KEY_FILE="${SOPS_AGE_KEY_FILE:-$OPS_DIR/age.key}"
ENC_FILE="$OPS_DIR/secrets.enc.yaml"

for tool in sops age-keygen openssl; do
  command -v "$tool" >/dev/null || { echo "FATAL: $tool not on PATH" >&2; exit 1; }
done

# ---------------------------------------------------------------------------
# 1. The age identity that decrypts everything
# ---------------------------------------------------------------------------
if [[ -f "$KEY_FILE" ]]; then
  echo "age key already exists at $KEY_FILE — keeping it"
else
  age-keygen -o "$KEY_FILE" 2>/dev/null
  chmod 600 "$KEY_FILE"
  echo "generated $KEY_FILE"
fi

PUBLIC_KEY="$(grep -oE 'age1[a-z0-9]+' "$KEY_FILE" | head -1)"
echo "public key: $PUBLIC_KEY"

# .sops.yaml means nobody has to remember the --age flag, and a secret can never be committed
# accidentally encrypted to the wrong key.
cat > "$REPO_ROOT/.sops.yaml" <<EOF
# Which key encrypts what. sops reads this automatically, so \`sops ops/secrets.enc.yaml\` just works.
creation_rules:
  - path_regex: ops/secrets\.enc\.yaml\$
    age: $PUBLIC_KEY
EOF
echo "wrote .sops.yaml"

# ---------------------------------------------------------------------------
# 2. Generate the actual secrets
# ---------------------------------------------------------------------------
# -s not -f: a failed first run can leave a zero-byte file behind (shell redirection creates the
# target before the command runs), and refusing to overwrite THAT would wedge the script permanently.
if [[ -s "$ENC_FILE" ]]; then
  echo "$ENC_FILE already exists — not overwriting. Edit it with: sops $ENC_FILE"
else
  TMP="$(mktemp)"
  # Deleted on any exit path, including failure: a plaintext secrets file left in /tmp defeats the
  # entire exercise.
  trap 'rm -f "$TMP" "$TMP.enc"' EXIT

  # RS256 signing keypair. 2048 is the floor for RS256; 4096 costs verification time on every
  # request for no meaningful gain at these key lifetimes, especially now that rotation works.
  JWT_PRIVATE="$(openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:2048 2>/dev/null)"
  JWT_PUBLIC="$(printf '%s' "$JWT_PRIVATE" | openssl rsa -pubout 2>/dev/null)"

  # 32 bytes for AES-256, which is what the encryption util expects.
  ENCRYPTION_KEY="$(openssl rand -base64 32)"
  DB_PASSWORD="$(openssl rand -base64 24 | tr -d '/+=')"
  DB_ROOT_PASSWORD="$(openssl rand -base64 24 | tr -d '/+=')"

  cat > "$TMP" <<EOF
# Nexus Identity secrets. Encrypted with SOPS + age — safe to commit.
# Edit with:  sops ops/secrets.enc.yaml
#
# Keys are written to files at deploy by write-secret-files.sh, because the app reads NAME_FILE
# before NAME and refuses to start in production on a plain env var (config/secrets.ts).
jwt_private_key: |
$(printf '%s' "$JWT_PRIVATE" | sed 's/^/  /')
jwt_public_key: |
$(printf '%s' "$JWT_PUBLIC" | sed 's/^/  /')
encryption_key: "$ENCRYPTION_KEY"
db_password: "$DB_PASSWORD"
db_root_password: "$DB_ROOT_PASSWORD"
EOF

  # --age explicitly: the .sops.yaml creation rule is keyed on the FINAL path, and we are encrypting
  # a temp file. Later edits via \`sops ops/secrets.enc.yaml\` pick the key up from the rule.
  # Encrypt to a temp file and move into place, so a failure never leaves a partial or empty
  # secrets file that later runs would treat as valid.
  # --config /dev/null: we are encrypting a file in /tmp, which cannot match the creation rule in
  # .sops.yaml (that rule is keyed on the final path). Without this, sops errors with "no matching
  # creation rules found" even though --age tells it exactly which key to use. Later edits via
  # \`sops ops/secrets.enc.yaml\` do match the rule and need no flags.
  sops --config /dev/null --encrypt --age "$PUBLIC_KEY" --input-type yaml --output-type yaml "$TMP" > "$TMP.enc"
  mv "$TMP.enc" "$ENC_FILE"
  echo "wrote $ENC_FILE (encrypted)"
fi

# ---------------------------------------------------------------------------
# 3. Make it impossible to commit the wrong thing
# ---------------------------------------------------------------------------
cat > "$OPS_DIR/.gitignore" <<'EOF'
# The age private key decrypts every secret. It must never be committed — back it up somewhere a
# person can reach it (password manager), because losing it means losing every secret.
age.key
*.key
# Plaintext secret files written at deploy time.
secrets/
EOF
echo "wrote ops/.gitignore"

cat <<EOF

Done.

  Commit:      .sops.yaml  and  ops/secrets.enc.yaml       (encrypted, safe)
  NEVER commit: ops/age.key                                 (already gitignored)

Back up ops/age.key into a password manager now. Every secret above is unrecoverable without it.

Day-to-day:
  sops ops/secrets.enc.yaml                # edit a secret (opens \$EDITOR, re-encrypts on save)
  ops/write-secret-files.sh                # decrypt to ops/secrets/*, for docker-compose
  git log -p ops/secrets.enc.yaml          # who changed which secret, and when

CI/CD: give the runner the age private key as SOPS_AGE_KEY, then run write-secret-files.sh
before docker compose up. That one variable is the only secret your CI needs to hold.
EOF
