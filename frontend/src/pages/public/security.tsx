import { Link } from 'react-router-dom';
import {
  Fingerprint,
  KeyRound,
  RefreshCw,
  ScanEye,
  Building2,
  ScrollText,
  ShieldCheck,
  ShieldAlert,
  Lock,
  ArrowRight,
  Check,
} from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

/**
 * Public security page.
 *
 * Deliberately built out of specifics — named algorithms, named RFCs, named attacks, and the
 * defects we found in our own integration — rather than the usual "bank-grade encryption" copy. A
 * buyer's security reviewer discounts adjectives and reads for details, so details are the argument.
 *
 * IMPORTANT, if you edit this page: it claims no certification we do not hold, and every control
 * described here corresponds to code in this repository with a test behind it. Adding an
 * unsubstantiated badge (SOC 2, ISO 27001, HIPAA, "penetration tested") turns an asset into a
 * liability the first time a reviewer asks for the report.
 */

const LIFECYCLE = [
  {
    icon: Lock,
    title: 'Stored',
    body: 'Passwords are hashed with Argon2id — memory-hard, so commodity GPU farms scale badly against it. TOTP seeds and third-party OAuth tokens are encrypted at rest. Recovery codes are hashed and single-use. Passkey public keys are stored in the clear because a public key is public: a dump of that table authenticates nobody.',
  },
  {
    icon: KeyRound,
    title: 'Signed in',
    body: 'Five gates before a password is even compared: per-IP and per-email rate limits, account status, the password itself, tenant-configured lockout, then a second factor. Wrong email and wrong password return the identical error, so the login form cannot be used to discover who has an account.',
  },
  {
    icon: RefreshCw,
    title: 'Issued',
    body: 'One short-lived RS256 access token plus one opaque, rotating refresh token bound to a family and a device. Every login path — password, MFA, passkey, social, magic link — issues sessions through a single code path, because a second copy is how one path quietly stops honouring policy.',
  },
  {
    icon: ScanEye,
    title: 'Checked',
    body: 'Each request verifies the signature against the key named by the token, with the algorithm pinned, then checks the revocation set and the permission version. Demote someone and their existing tokens go stale at once rather than at expiry.',
  },
  {
    icon: ShieldAlert,
    title: 'Revoked',
    body: 'Signature checks cannot see a session ended after the token was signed, so revocation is a live lookup. End a session in the dashboard and the next request into any connected product is refused — not whenever the token happened to expire.',
  },
];

const ATTACKS = [
  {
    attack: 'Phishing — a fake login page relaying the real code',
    defence:
      'Passkeys. The browser signs over the origin it actually connected to, so a credential registered for your domain produces nothing usable on a look-alike. There is no code for the victim to read out and nothing for the attacker to forward.',
    strong: true,
  },
  {
    attack: 'Credential stuffing from a breach list',
    defence: 'Per-IP and per-email rate limits, tenant-configured lockout, and Argon2id making each guess expensive.',
  },
  {
    attack: 'A stolen refresh token replayed from another machine',
    defence:
      'Refresh tokens are device-bound and single-use. A replay revokes the entire token family, ends the session and files an audit entry — so theft costs the attacker one attempt and tells you it happened.',
    strong: true,
  },
  {
    attack: 'A forged or tampered token',
    defence:
      'RS256 with the verification key selected from our own published keyring and the algorithm pinned — closing the "alg: none" and RS256-to-HS256 confusion attacks that break naive JWT handling.',
  },
  {
    attack: 'A cloned authenticator',
    defence: 'Signature counters are tracked; a counter that stops advancing is refused and logged.',
  },
  {
    attack: 'Someone keeping access after you remove it',
    defence:
      'Suspend, lock, or revoke and it lands on the next request into every connected product — enforced by us, not by each application remembering to check.',
    strong: true,
  },
  {
    attack: 'Reaching another tenant’s data',
    defence:
      'Every query is organization-scoped, and a non-member gets a 404 rather than a 403 — so the API will not even confirm that another tenant exists.',
  },
  {
    attack: 'An end user of your product reaching our admin console',
    defence:
      'End users hold a valid login and no standing in the platform. The distinction is enforced in the data model, not hidden in the UI.',
  },
];

const STANDARDS = [
  { label: 'Argon2id password hashing', note: 'OWASP first choice' },
  { label: 'WebAuthn / FIDO2 passkeys', note: 'phishing-resistant' },
  { label: 'RS256 with JWKS key rotation', note: 'RFC 7517' },
  { label: 'Thumbprint key IDs', note: 'RFC 7638' },
  { label: 'Rotating refresh + reuse detection', note: 'OAuth 2.1 BCP' },
  { label: 'Token introspection', note: 'RFC 7662' },
  { label: 'JWT hardening: iss, aud, alg pinned', note: 'RFC 8725' },
  { label: 'HMAC-SHA256 signed webhooks', note: 'verifiable delivery' },
  { label: 'TOTP with hashed recovery codes', note: 'RFC 6238' },
];

export function SecurityPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:px-8">
      {/* ---- Hero ---- */}
      <div className="mx-auto max-w-3xl text-center">
        <Badge variant="secondary" className="mb-4">
          Security
        </Badge>
        <h1 className="text-balance text-4xl font-bold tracking-tight sm:text-5xl">
          Authentication is the one thing you shouldn't write yourself
        </h1>
        <p className="mt-5 text-pretty text-lg text-muted-foreground">
          Not because it's hard to make work — it's easy to make work. It's hard to make{' '}
          <em>fail safely</em>. Below is exactly how we handle that, in specifics you can check rather
          than adjectives you can't.
        </p>
      </div>

      {/* ---- The honest argument ---- */}
      <Card className="mx-auto mt-14 max-w-3xl border-primary/30">
        <CardHeader>
          <CardTitle className="text-xl">Why trust us? Because we look for our own failures.</CardTitle>
          <CardDescription>
            The most useful thing we can tell you isn't a list of features. It's what testing found.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4 text-sm">
          <p className="text-muted-foreground">
            When we connected our own first production application, we did not assume the integration was
            correct — we attacked it. Four real bypasses turned up, every one of which a hand-written
            authentication layer would still be shipping today:
          </p>
          <ul className="flex flex-col gap-3">
            {[
              ['A suspended user could still sign in', 'the app read “account suspended” as “couldn’t verify” and fell back to its own password check'],
              ['Multi-factor authentication could be skipped entirely', 'the same mistake applied to the “code required” response'],
              ['Revocation silently did nothing', 'the liveness check was failing open, so nobody noticed it was rejecting our own calls'],
              ['Any tenant admin could list every organization', 'one missing scope on one query'],
            ].map(([title, detail]) => (
              <li key={title} className="flex gap-3">
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
                <span>
                  <strong className="font-medium text-foreground">{title}</strong>
                  <span className="text-muted-foreground"> — {detail}.</span>
                </span>
              </li>
            ))}
          </ul>
          <p className="text-muted-foreground">
            All four are closed, each with a test that fails if it ever comes back. We mention them because
            the lesson generalises: these are not exotic bugs. They are the{' '}
            <strong className="text-foreground">normal</strong> outcome of building authentication as a
            side quest — and they don't announce themselves, because the login screen keeps working
            perfectly the whole time.
          </p>
        </CardContent>
      </Card>

      {/* ---- Lifecycle ---- */}
      <section className="mt-20">
        <h2 className="text-2xl font-bold tracking-tight">The life of one sign-in</h2>
        <p className="mt-2 max-w-2xl text-muted-foreground">
          Five stages, each with its own job. A weakness at any one of them undoes the other four, which is
          why they're designed together.
        </p>
        <div className="mt-8 flex flex-col gap-4">
          {LIFECYCLE.map((stage, index) => (
            <Card key={stage.title}>
              <CardContent className="flex gap-5 pt-6">
                <div className="flex flex-col items-center">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-foreground">
                    <stage.icon className="h-5 w-5" />
                  </span>
                  {index < LIFECYCLE.length - 1 && <span className="mt-2 w-px flex-1 bg-border" />}
                </div>
                <div>
                  <h3 className="font-semibold">{stage.title}</h3>
                  <p className="mt-1.5 text-sm text-muted-foreground">{stage.body}</p>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>

      {/* ---- Attack / defence ---- */}
      <section className="mt-20">
        <h2 className="text-2xl font-bold tracking-tight">What we're defending against</h2>
        <p className="mt-2 max-w-2xl text-muted-foreground">
          Named attacks and the specific control that stops each one. Anything marked{' '}
          <ShieldCheck className="inline h-3.5 w-3.5 text-primary" /> is a property most in-house
          implementations simply don't have.
        </p>
        <div className="mt-8 grid gap-4 md:grid-cols-2">
          {ATTACKS.map((row) => (
            <Card key={row.attack} className={row.strong ? 'border-primary/30' : undefined}>
              <CardContent className="pt-6">
                <p className="flex items-start gap-2 font-medium">
                  {row.strong && <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" />}
                  {row.attack}
                </p>
                <p className="mt-2 text-sm text-muted-foreground">{row.defence}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>

      {/* ---- Passkeys spotlight ---- */}
      <Card className="mt-20 overflow-hidden">
        <CardContent className="grid gap-8 pt-6 md:grid-cols-2 md:items-center">
          <div>
            <Fingerprint className="mb-3 h-7 w-7 text-primary" />
            <h2 className="text-2xl font-bold tracking-tight">Passkeys, because codes can be relayed</h2>
            <p className="mt-3 text-sm text-muted-foreground">
              A six-digit code is a secret the user can be talked into handing over. An attacker puts a
              convincing copy of your login page in front of them, collects the password and the code, and
              forwards both inside the thirty-second window. Every other control — lockout, revocation,
              session limits — sits behind that door.
            </p>
            <p className="mt-3 text-sm text-muted-foreground">
              A passkey removes the thing there is to hand over. The private key never leaves the device,
              and the signature covers the address the browser genuinely connected to, so a look-alike
              domain gets a signature no one will accept. Nothing to type, nothing to relay, nothing to
              reuse.
            </p>
          </div>
          <ul className="flex flex-col gap-3 rounded-lg border border-border bg-muted/40 p-6 text-sm">
            {[
              'Fingerprint, face, screen lock or hardware key',
              'Sign in with no username and no password',
              'Cannot be phished, reused, or read out over the phone',
              'Satisfies a required-MFA policy on its own',
              'Cloned-authenticator detection built in',
            ].map((item) => (
              <li key={item} className="flex items-start gap-2">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                {item}
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>

      {/* ---- Your control ---- */}
      <section className="mt-20 grid gap-6 md:grid-cols-3">
        <Card>
          <CardHeader>
            <Building2 className="mb-2 h-5 w-5 text-primary" />
            <CardTitle className="text-base">Your rules, your tenant</CardTitle>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground">
            Password complexity, lockout thresholds, token lifetimes, idle timeout, concurrent-session
            limits and required MFA are yours to set — and they take effect in your product on the next
            sign-in, with no deploy on your side.
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <ScrollText className="mb-2 h-5 w-5 text-primary" />
            <CardTitle className="text-base">Everything is on the record</CardTitle>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground">
            Every sign-in, refusal, lockout, policy change and administrative action is recorded with actor,
            target and address. The audit log and the webhook stream come from one source, so they cannot
            tell you two different stories.
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <ShieldCheck className="mb-2 h-5 w-5 text-primary" />
            <CardTitle className="text-base">Safe defaults, in the type system</CardTitle>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground">
            Our SDK reports "suspended" and "second factor required" as distinct outcomes from "wrong
            password", so the bypasses described above are a compile error in your code rather than a
            judgement call.
          </CardContent>
        </Card>
      </section>

      {/* ---- Standards ---- */}
      <section className="mt-20">
        <h2 className="text-2xl font-bold tracking-tight">Standards, not inventions</h2>
        <p className="mt-2 max-w-2xl text-muted-foreground">
          Cryptography we designed ourselves would be a reason for concern, not confidence. Every primitive
          here is a published standard with public review behind it.
        </p>
        <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {STANDARDS.map((item) => (
            <div key={item.label} className="rounded-lg border border-border p-4">
              <p className="text-sm font-medium">{item.label}</p>
              <p className="mt-0.5 text-xs text-muted-foreground">{item.note}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ---- What we don't claim ---- */}
      <Card className="mt-20 border-dashed">
        <CardHeader>
          <CardTitle className="text-xl">What we don't claim</CardTitle>
          <CardDescription>
            A security page that only lists strengths isn't telling you the whole story.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3 text-sm text-muted-foreground">
          <p>
            <strong className="text-foreground">No certifications yet.</strong> We are not SOC 2 or ISO 27001
            certified, and we won't imply otherwise. What we do provide is the audit trail and access
            controls those audits ask for, so the groundwork is in place when you need it.
          </p>
          <p>
            <strong className="text-foreground">Access tokens are bearer tokens.</strong> Short-lived and
            revocable, but whoever holds one can use it until it expires or you revoke it. Cryptographic
            sender-binding (DPoP) is on our roadmap; we would rather tell you that than let you assume
            otherwise.
          </p>
          <p>
            <strong className="text-foreground">Outage behaviour is your decision.</strong> If we're
            unreachable, your application chooses between refusing sign-ins and falling back to its own
            check. Falling back re-opens the suspension gap for the duration, so our SDK makes you choose
            deliberately instead of defaulting quietly.
          </p>
          <p>
            Found something we've missed?{' '}
            <Link to="/contact" className="text-primary underline">
              Tell us
            </Link>
            . We would rather hear it from you than from an incident.
          </p>
        </CardContent>
      </Card>

      {/* ---- CTA ---- */}
      <div className="mt-20 rounded-xl border border-border bg-muted/40 p-10 text-center">
        <h2 className="text-2xl font-bold tracking-tight">Read the details, then decide</h2>
        <p className="mx-auto mt-3 max-w-xl text-muted-foreground">
          Every control on this page is documented endpoint by endpoint. Connect a product in an afternoon
          and check the behaviour yourself — suspend a user, revoke a session, tighten a policy, and watch it
          land.
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <Button asChild>
            <Link to="/register">
              Start free <ArrowRight className="h-4 w-4" />
            </Link>
          </Button>
          <Button variant="outline" asChild>
            <Link to="/docs">Read the docs</Link>
          </Button>
          <Button variant="ghost" asChild>
            <Link to="/contact">Talk to us</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
