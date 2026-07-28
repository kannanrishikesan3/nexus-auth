# ops — running Nexus in production

## The three availability steps, in order

1. **`docker-compose.prod.yml`** — two API replicas behind Caddy, real readiness checks, graceful
   shutdown. Removes single-process outages and deploy downtime.
2. **Managed MySQL + Redis** with automated backups and a read replica. This is the one that matters
   most: the compose file still has a single MySQL volume, which is exactly the failure that took
   this environment down.
3. **App containers across two availability zones.**

Do not stop after step 1. For a multi-tenant identity service, one outage is *every* customer's
outage simultaneously.

## Secrets

The app reads `NAME_FILE` before `NAME`, and **refuses to boot in production** on a plain env var
for `JWT_PRIVATE_KEY` or `ENCRYPTION_KEY`. Any tool that can write a file works.

Recommended, ascending operational cost:

| Option | Server? | When |
|---|---|---|
| **SOPS + age** | none | Start here. Encrypted secrets in git, decrypted by CI to `ops/secrets/`. No new SPOF |
| Docker / Kubernetes secrets | none extra | Already available if you use either |
| OpenBao or Infisical | yes | Once you need dynamic credentials or per-secret access audit |

If you use a vault, template it **to files** with an agent. Do not have the app query it on the boot
path — a vault the app must reach to start is one more thing that can take every customer down.

```bash
# SOPS + age, one-time setup
age-keygen -o ops/age.key                        # keep this OUT of git
sops --encrypt --age <public-key> ops/secrets.env > ops/secrets.enc.env

# at deploy
sops --decrypt ops/secrets.enc.env > /tmp/s.env && ops/write-secret-files.sh /tmp/s.env
```

## Backups

```bash
ops/backup.sh          # daily via cron
ops/restore-drill.sh   # WEEKLY via cron — this is the one that matters
```

`restore-drill.sh` restores the newest backup into a scratch database, verifies the tables whose loss
is unrecoverable, compares row counts against live, and confirms password hashes survived the round
trip. Until it has passed, you do not have a backup — you have a file.

**Why the stakes are higher than usual:** passkey public keys and TOTP seeds cannot be regenerated.
Lose those rows and the affected users are locked out permanently — no reset flow exists, because
that is precisely what makes them phishing-resistant.

Copy backups off-site. A backup on the same host as its database dies with it.

## Key rotation

Signing keys are rotatable without invalidating tokens in flight — see `src/config/signing-keys.ts`.

1. Generate a new pair. Set `JWT_PRIVATE_KEY`/`JWT_PUBLIC_KEY` to it, move the outgoing **public**
   key into `JWT_RETIRED_PUBLIC_KEYS`. Deploy.
2. After the longest access-token TTL has elapsed, drop the retired key. Deploy.

`kid` is the RFC 7638 thumbprint, so it is derived from the key material and cannot silently point at
a different key after a rotation.
