import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Link } from 'react-router-dom';
import {
  AppWindow,
  Check,
  Copy,
  ShieldCheck,
  Webhook,
  SlidersHorizontal,
  ScrollText,
  ArrowRight,
  Package,
} from 'lucide-react';
import { PageHeader } from '@/components/page-header';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { PageSpinner } from '@/components/spinner';
import { EmptyState } from '@/components/empty-state';
import { applicationsApi } from '@/api/applications';

/**
 * Where this Nexus instance actually lives — the value customers paste into their own config.
 *
 * Derived from the address the console is being served on, not hardcoded. A baked-in localhost
 * default is a quiet trap on a page like this: deployed to production it would hand every customer
 * an integration snippet pointing at their own machine, which fails in a way that looks like our
 * API is broken. VITE_PUBLIC_API_URL still overrides, for the case where the API sits on a
 * different host from the console.
 */
const API_BASE =
  (import.meta.env.VITE_PUBLIC_API_URL as string | undefined) ??
  (typeof window !== 'undefined' ? `${window.location.origin}/api/v1` : '/api/v1');
/** Signing keys sit at the server root, ABOVE the /api/v1 prefix. A common integration trip-up. */
const JWKS_URL = new URL('/.well-known/jwks.json', API_BASE).toString();

function CodeBlock({ code, language }: { code: string; language?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="relative">
      {language && (
        <span className="absolute right-12 top-2.5 text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
          {language}
        </span>
      )}
      <Button
        variant="ghost"
        size="icon"
        className="absolute right-1.5 top-1.5 h-7 w-7"
        onClick={() => {
          navigator.clipboard.writeText(code);
          setCopied(true);
          toast.success('Copied.');
          setTimeout(() => setCopied(false), 1500);
        }}
      >
        {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
      </Button>
      <pre className="overflow-x-auto rounded-md border border-border bg-muted/60 p-3 pr-14 text-xs leading-relaxed">
        <code>{code}</code>
      </pre>
    </div>
  );
}

function Step({ n, title, children, done }: { n: number; title: string; children: React.ReactNode; done?: boolean }) {
  return (
    <div className="flex gap-4">
      <div className="flex flex-col items-center">
        <span
          className={
            'flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold ' +
            (done ? 'bg-primary text-primary-foreground' : 'border border-border bg-muted text-muted-foreground')
          }
        >
          {done ? <Check className="h-3.5 w-3.5" /> : n}
        </span>
        <span className="mt-1 w-px flex-1 bg-border" />
      </div>
      <div className="min-w-0 flex-1 pb-8">
        <h3 className="mb-2 font-semibold">{title}</h3>
        <div className="flex flex-col gap-3 text-sm text-muted-foreground">{children}</div>
      </div>
    </div>
  );
}

const CAPABILITIES = [
  {
    icon: ShieldCheck,
    title: 'Credential verification',
    body: 'Passwords are checked against Nexus and hashed with Argon2id. Suspensions, locks and MFA challenges take effect in your product without any code of your own.',
    to: '/admin/users',
    link: 'Users',
  },
  {
    icon: SlidersHorizontal,
    title: 'Session & password policy',
    body: 'Token lifetimes, idle timeout, concurrent-session limits and password rules are set here and applied on every request your product serves.',
    to: '/admin/session-policies',
    link: 'Session Policies',
  },
  {
    icon: ScrollText,
    title: 'Audit & security logs',
    body: 'Every login, refresh, lockout and admin action from your product lands in one searchable trail.',
    to: '/admin/audit-logs',
    link: 'Audit Logs',
  },
  {
    icon: Webhook,
    title: 'Webhooks',
    body: 'Subscribe your systems to the same event stream — signed, retried with exponential backoff, with per-attempt delivery logs.',
    to: '/admin/webhooks',
    link: 'Webhooks',
  },
];

export function IntegrationPage() {
  const { data: apps, isLoading } = useQuery({ queryKey: ['admin', 'applications'], queryFn: () => applicationsApi.list() });
  const [selectedId, setSelectedId] = useState<string>('');

  if (isLoading) return <PageSpinner />;

  const rows = apps?.data ?? [];
  const app = rows.find((a) => String(a.id) === selectedId) ?? rows[0];
  const clientId = app?.clientId ?? 'app_YOUR_CLIENT_ID';

  const installSnippet = 'npm install @nexus-identity/node';

  const envSnippet = `# Nexus Identity — server-side only. Never expose these to a browser.
NEXUS_BASE_URL=${API_BASE}
NEXUS_CLIENT_ID=${clientId}
NEXUS_CLIENT_SECRET=<the nxa_… secret, shown once when you create or rotate the application>`;

  const sdkSetupSnippet = `// nexus.ts — one file, shared by your whole app.
import { createNexusClient } from "@nexus-identity/node";

export const nexus = createNexusClient({
  baseUrl: process.env.NEXUS_BASE_URL!,
  clientId: process.env.NEXUS_CLIENT_ID!,
  clientSecret: process.env.NEXUS_CLIENT_SECRET!,
  secureCookies: process.env.NODE_ENV === "production",
});`;

  const sdkWireSnippet = `import { nexus } from "./nexus";

// Sign-in: password check, MFA challenge, lockout and suspension all handled.
app.post("/api/login", nexus.loginHandler({
  onAuthenticated: async (req, { claims }) => {
    // Your own bookkeeping — find the local row, log the activity, shape the response.
    const user = await Users.findOne({ where: { email: claims.email } });
    return { user: { id: user.id, role: user.role } };
  },
}));

app.post("/api/login/mfa", nexus.mfaHandler());
app.post("/api/session/refresh", nexus.refreshHandler());
app.post("/api/logout", nexus.logoutHandler());

// Everything below is now governed by this organization's Session Policies:
// token lifetimes, idle timeout, concurrent-session limit, instant revocation.
app.use("/api", nexus.protect());

app.get("/api/reports", nexus.requirePermission("reports:read"), handler);
app.get("/api/admin", nexus.requireRole("admin", "super_admin"), handler);`;

  const sdkExistingSessionSnippet = `// Already have your own login session (Passport, express-session, NextAuth)?
// Bind it to the Nexus session at login. protect() then re-derives its validity from
// Nexus on every request instead of trusting your cookie on its own.
//
// This one line decides whether the Session Policies page means anything: an
// independent cookie will happily outlive the Nexus session it came from.
req.login(user, async () => {
  await nexus.attachSession(req, res, session);
  res.json({ ok: true });
});`;

  const sdkSignupSnippet = `// Sign-up: check the password against the tenant policy, then create the user in
// Nexus. They become an end user of THIS application inside your organization —
// they cannot reach the Nexus admin console.
const { valid, message } = await nexus.validatePassword(password);
if (!valid) return res.status(400).json({ error: message });

await nexus.provision({ email, password, name });`;

  const sdkMigrateSnippet = `// Migrating existing users: on a successful legacy login, hand the credential to
// Nexus once. Nexus adopts the password only for an account that has none there
// yet, so a password later rotated in Nexus is never reverted to your old copy.
if (await bcrypt.compare(password, user.passwordHash)) {
  await nexus.provision({ email: user.email, password, name: user.name });
}`;

  const rawLoginSnippet = `# Not on Node? The SDK is a thin wrapper over plain HTTP.

# 1. Verify a credential (public endpoint — the password IS the credential)
POST ${API_BASE}/auth/login
Content-Type: application/json
{ "email": "...", "password": "...", "rememberMe": true }

#   200 + accessToken           signed in (refresh token arrives as an nx_refresh cookie)
#   202 + mfaRequired/mfaToken  password correct, second factor owed
#   403                         suspended / locked — honor it, never fall back locally
#   401                         wrong credentials
#   429                         rate limited

# 2. Finish an MFA challenge
POST ${API_BASE}/auth/mfa/verify        { "mfaToken": "...", "code": "123456" }

# 3. Rotate (send the nx_refresh cookie; replaying an old token kills the family)
POST ${API_BASE}/auth/refresh

# 4. End the session, so it leaves the admin's session list
POST ${API_BASE}/auth/logout            Authorization: Bearer <user access token>`;

  const rawServerSnippet = `# These take your APPLICATION SECRET as the bearer token — this is your backend
# identifying itself, not a user token.

# Signing keys, for local RS256 verification. Note: server ROOT, not under /api/v1.
GET ${JWKS_URL}
#   verify with issuer "nexus-identity", audience "nexus-identity-api"

# Is this token still live? Catches revocation, suspension, permission changes and
# the idle timeout — none of which a signature check can see.
POST ${API_BASE}/introspect             Authorization: Bearer <NEXUS_CLIENT_SECRET>
{ "token": "<user access token>" }
#   -> { "active": true | false, "reason": "session_revoked" | "idle_timeout" | ... }

# This organization's live rules, so you hardcode nothing.
GET ${API_BASE}/policy                  Authorization: Bearer <NEXUS_CLIENT_SECRET>
#   -> { password: {...}, session: {...}, auth: {...} }

# Bring a user into Nexus (application secret required — it says which app they join).
POST ${API_BASE}/provision              Authorization: Bearer <NEXUS_CLIENT_SECRET>
{ "email": "...", "password": "...", "name": "..." }`;

  return (
    <div className="max-w-4xl">
      <PageHeader
        title="Connect your product"
        description="Hand sign-in over to Nexus in about ten lines. Snippets below are filled in with this organization's real credentials."
      />

      {!rows.length ? (
        <Card>
          <CardContent className="p-6">
            <EmptyState
              icon={AppWindow}
              title="Create an application first"
              description="Each product that signs people in needs its own credentials. Create one, then come back here for its integration steps."
            />
            <div className="mt-4 flex justify-center">
              <Button asChild>
                <Link to="/admin/applications">
                  Go to Applications <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : (
        <>
          <Card className="mb-6">
            <CardHeader>
              <CardTitle className="text-base">Integrating</CardTitle>
              <CardDescription>Snippets on this page use the credentials of the application you pick here.</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-wrap items-center gap-3">
              <Select value={String(app?.id ?? '')} onValueChange={setSelectedId}>
                <SelectTrigger className="w-64">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {rows.map((a) => (
                    <SelectItem key={a.id} value={String(a.id)}>
                      {a.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <code className="rounded-md border border-border bg-muted px-2 py-1.5 font-mono text-xs">{clientId}</code>
              {app?.enabled ? <Badge variant="success">Enabled</Badge> : <Badge variant="secondary">Disabled</Badge>}
            </CardContent>
          </Card>

          <Card className="mb-6">
            <CardContent className="pt-6">
              <Step n={1} title="Register the application" done={rows.length > 0}>
                <p>
                  Done — <strong>{app?.name}</strong> exists. Its <em>client ID</em> names your product; its{' '}
                  <em>client secret</em> proves it's really you, and is what authenticates your backend for provisioning,
                  introspection and policy reads. The secret is shown only at creation and rotation, so if you don't have it,
                  rotate it on{' '}
                  <Link className="text-primary underline" to="/admin/applications">
                    Applications
                  </Link>
                  . Rotation is immediate and has no grace period — update your config in the same change.
                </p>
              </Step>

              <Step n={2} title="Install the SDK">
                <p>
                  The SDK is what makes this small. It gets the three things hand-written integrations get wrong: honoring a{' '}
                  <em>403 suspended</em> and a <em>202 MFA required</em> instead of falling back to a local password check,
                  binding your own session to the Nexus one, and checking liveness rather than just the signature.
                </p>
                <CodeBlock language="bash" code={installSnippet} />
                <CodeBlock language="env" code={envSnippet} />
                <CodeBlock language="typescript" code={sdkSetupSnippet} />
              </Step>

              <Step n={3} title="Wire it up">
                <p>Four routes and one middleware. That's the whole integration.</p>
                <CodeBlock language="typescript" code={sdkWireSnippet} />
                <p className="rounded-md border border-border bg-muted/40 p-3">
                  <strong className="text-foreground">Already have your own login session?</strong> Add one line so it stops
                  being an independent credential.
                </p>
                <CodeBlock language="typescript" code={sdkExistingSessionSnippet} />
              </Step>

              <Step n={4} title="Bring your users across">
                <Tabs defaultValue="signup">
                  <TabsList>
                    <TabsTrigger value="signup">New sign-ups</TabsTrigger>
                    <TabsTrigger value="migrate">Existing users</TabsTrigger>
                  </TabsList>
                  <TabsContent value="signup" className="pt-3">
                    <CodeBlock language="typescript" code={sdkSignupSnippet} />
                  </TabsContent>
                  <TabsContent value="migrate" className="pt-3">
                    <CodeBlock language="typescript" code={sdkMigrateSnippet} />
                  </TabsContent>
                </Tabs>
              </Step>

              <Step n={5} title="Confirm it's really working">
                <p>
                  Check each of these rather than assuming. The usual failure isn't a crash — it's a setting that saves here
                  and is never read there.
                </p>
                <ul className="ml-4 list-disc space-y-1">
                  <li>Sign in through your product; the session appears under that user in Nexus.</li>
                  <li>Revoke it here; your product rejects the next request.</li>
                  <li>Suspend the user here; your product refuses the login and doesn't fall back.</li>
                  <li>Lower the idle timeout; an idle session in your product expires accordingly.</li>
                  <li>Tighten the password policy; your product rejects a weak password at sign-up.</li>
                  <li>The login appears in Audit Logs and fires any matching webhook.</li>
                </ul>
              </Step>
            </CardContent>
          </Card>

          <Card className="mb-6">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Package className="h-4 w-4" /> Another language?
              </CardTitle>
              <CardDescription>
                The SDK is a thin wrapper over plain HTTP — anything that can make a request can integrate.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Tabs defaultValue="login">
                <TabsList>
                  <TabsTrigger value="login">Sign-in</TabsTrigger>
                  <TabsTrigger value="server">Verification & policy</TabsTrigger>
                </TabsList>
                <TabsContent value="login" className="pt-3">
                  <CodeBlock language="http" code={rawLoginSnippet} />
                </TabsContent>
                <TabsContent value="server" className="pt-3">
                  <CodeBlock language="http" code={rawServerSnippet} />
                </TabsContent>
              </Tabs>
            </CardContent>
          </Card>

          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-muted-foreground">
            What Nexus runs for you once connected
          </h2>
          <div className="grid gap-4 sm:grid-cols-2">
            {CAPABILITIES.map((cap) => (
              <Card key={cap.title}>
                <CardContent className="pt-6">
                  <cap.icon className="mb-2 h-5 w-5 text-primary" />
                  <h3 className="mb-1 font-semibold">{cap.title}</h3>
                  <p className="mb-3 text-sm text-muted-foreground">{cap.body}</p>
                  <Link className="inline-flex items-center gap-1 text-sm text-primary hover:underline" to={cap.to}>
                    {cap.link} <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </CardContent>
              </Card>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
