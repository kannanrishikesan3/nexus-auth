import { readFileSync } from 'fs';

/**
 * Where secrets come from.
 *
 * Keeping the JWT signing key and the data-encryption key in .env means one leaked host or one
 * accidental `git add` forges tokens for every tenant and decrypts every stored TOTP seed. But the
 * fix is NOT "run HashiCorp Vault": a vault the app must reach on boot is a second thing that can be
 * down, and availability is already the biggest risk here. Trading a confidentiality problem for an
 * availability problem is not an upgrade.
 *
 * So this indirection instead — the `_FILE` convention that Docker secrets, Kubernetes secret
 * mounts, AWS Secrets Manager CSI, Vault Agent templating and SOPS all already speak:
 *
 *     JWT_PRIVATE_KEY=...            # plain env — development only
 *     JWT_PRIVATE_KEY_FILE=/run/secrets/jwt_private_key   # anything that can write a file
 *
 * The secret arrives as a file on disk, written by whatever your platform provides. The app has no
 * vault client, no vault credentials, no network dependency at boot, and no code change when you
 * change vaults. Read once at startup and held in memory — a secret re-read per request is a
 * filesystem call on the hot path for no benefit.
 *
 * RECOMMENDED, in ascending order of operational cost:
 *
 *   1. SOPS + age (github.com/getsops/sops) — free, open source, NO SERVER. Secrets live encrypted
 *      in git; CI decrypts to files at deploy. Correct choice for a small team: solves the leak
 *      problem without adding an SPOF, and gives you the audit trail of git history.
 *   2. Docker secrets / Kubernetes Secrets — already there if you use either, writes files natively.
 *   3. OpenBao (openbao.org — the truly-OSS Vault fork) or Infisical, with an agent that TEMPLATES
 *      TO FILES rather than being queried at runtime. Worth it once you need dynamic credentials or
 *      per-secret access audit. Do not let the app call it directly on the boot path.
 *
 * Whichever you pick, the code below does not change.
 */

interface SecretOptions {
  /** Development-only default. Never provide one for a production secret. */
  fallback?: string;
  /** PEM keys arrive with literal \n when they come through an env var. */
  unescapeNewlines?: boolean;
}

/**
 * Reads `NAME_FILE` first, then `NAME`. File wins, because a platform that mounts secrets as files
 * is the more trustworthy source — and if both are set, the plain env var is almost certainly a
 * leftover from development that we would rather ignore than silently prefer.
 */
export function readSecret(name: string, options: SecretOptions = {}): string {
  const filePath = process.env[`${name}_FILE`];

  if (filePath) {
    try {
      // Trailing newline trimmed: `echo secret > file` adds one, and a signing key with a stray
      // newline fails in a way that looks like a corrupt key rather than a shell mistake.
      return readFileSync(filePath, 'utf8').replace(/\n$/, '');
    } catch (err) {
      // Fail loud. Falling back to the env var here would mean a broken secret mount silently
      // downgrades to a stale development key — the worst possible outcome, because it boots.
      throw new Error(`Could not read ${name} from ${filePath}: ${(err as Error).message}`);
    }
  }

  const value = process.env[name] ?? options.fallback;
  if (value === undefined) {
    throw new Error(`Missing secret ${name}. Set ${name} or ${name}_FILE.`);
  }
  return options.unescapeNewlines ? value.replace(/\\n/g, '\n') : value;
}

/**
 * Refuses to start in production on a secret that came from a plain env var, or on a known
 * development default.
 *
 * This is deliberately a hard failure rather than a warning. Every real incident of this kind is a
 * development default that reached production because a warning scrolled past in a deploy log.
 */
export function assertProductionSecrets(nodeEnv: string, secrets: Record<string, string>): void {
  if (nodeEnv !== 'production') return;

  const problems: string[] = [];
  for (const [name, value] of Object.entries(secrets)) {
    if (!process.env[`${name}_FILE`]) {
      problems.push(`${name} is set from a plain environment variable — use ${name}_FILE in production`);
    }
    if (!value || value.length < 16) problems.push(`${name} is empty or implausibly short`);
    if (/change[-_ ]?me|example|placeholder|development|localhost/i.test(value)) {
      problems.push(`${name} still looks like a development placeholder`);
    }
  }

  if (problems.length) {
    throw new Error(`Refusing to start in production:\n  - ${problems.join('\n  - ')}`);
  }
}
