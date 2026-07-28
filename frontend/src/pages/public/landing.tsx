import { Link } from 'react-router-dom';
import { ShieldCheck, KeyRound, Users, Fingerprint, Webhook, BarChart3, Check, ChevronDown } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';

const FEATURES = [
  { icon: KeyRound, title: 'Universal Login', description: 'One hosted authentication surface for every app — password, social, magic link, and OTP.' },
  { icon: ShieldCheck, title: 'MFA & Recovery', description: 'TOTP-based multi-factor authentication with one-time recovery codes.' },
  { icon: Users, title: 'Organizations & RBAC', description: 'Fine-grained roles and permissions, scoped per organization or platform-wide.' },
  { icon: Fingerprint, title: 'Social & Enterprise SSO', description: 'Google, GitHub, Microsoft, Apple, LinkedIn, and Facebook out of the box.' },
  { icon: Webhook, title: 'Webhooks & API Keys', description: 'React to identity events in real time and integrate securely from your backend.' },
  { icon: BarChart3, title: 'Audit & Analytics', description: 'Every privileged action logged — built for compliance from day one.' },
];

const PRICING = [
  { name: 'Free', price: '$0', description: 'For side projects and evaluation.', features: ['Up to 1,000 MAUs', 'Email/password + social login', 'Community support'], highlighted: false },
  { name: 'Pro', price: '$49', description: 'For growing products.', features: ['Up to 25,000 MAUs', 'MFA & organizations', 'Audit logs', 'Priority support'], highlighted: true },
  { name: 'Enterprise', price: 'Custom', description: 'For regulated, large-scale platforms.', features: ['Unlimited MAUs', 'SSO & advanced RBAC', 'SLA & dedicated support', 'Compliance reporting'], highlighted: false },
];

const TESTIMONIALS = [
  { quote: 'Nexus Identity let us retire three homegrown auth services in a single quarter.', author: 'VP Engineering, fintech scale-up' },
  { quote: 'The audit trail alone paid for our SOC2 readiness project.', author: 'Head of Security, healthtech' },
  { quote: 'Our support team finally has a real permission model instead of one shared admin password.', author: 'Platform Lead, B2B SaaS' },
];

const INTEGRATIONS = ['Google', 'GitHub', 'Microsoft', 'Apple', 'LinkedIn', 'Facebook', 'Slack', 'Stripe'];

const FAQS = [
  { q: 'Is this a hosted service or self-hosted?', a: 'Nexus Identity is self-hosted by design — you run it on your own MySQL + Redis + Node.js infrastructure and keep full control of identity data.' },
  { q: 'Does it support multi-tenant organizations?', a: 'Yes. Every user belongs to one or more organizations, and roles/permissions can be platform-wide or scoped to a specific organization.' },
  { q: 'How are passwords stored?', a: 'Argon2id, a memory-hard hashing algorithm, with configurable per-organization password policies.' },
  { q: 'Can I bring my own SMTP/SMS provider?', a: 'Yes — email and SMS delivery are pluggable adapters, with a console dev-transport for local testing.' },
];

export function LandingPage() {
  return (
    <div>
      <section className="mx-auto max-w-7xl px-4 py-20 text-center sm:px-6 lg:px-8 lg:py-28">
        <div className="mx-auto mb-4 inline-flex items-center gap-2 rounded-full border border-border px-3 py-1 text-xs text-muted-foreground">
          <ShieldCheck className="h-3.5 w-3.5 text-primary" /> Enterprise-grade identity, self-hosted
        </div>
        <h1 className="mx-auto max-w-3xl text-4xl font-semibold tracking-tight text-balance sm:text-5xl lg:text-6xl">
          One identity platform for every product you build
        </h1>
        <p className="mx-auto mt-5 max-w-2xl text-lg text-muted-foreground">
          Universal login, MFA, organizations, and full RBAC — the Auth0-class control plane your engineering team fully owns.
        </p>
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <Button size="lg" asChild>
            <Link to="/register?trial=1">Start Free Trial</Link>
          </Button>
          <Button size="lg" variant="outline" asChild>
            <Link to="/docs">Read the docs</Link>
          </Button>
        </div>
      </section>

      <section id="features" className="border-t border-border bg-muted/30 py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <h2 className="text-3xl font-semibold tracking-tight">Everything an identity plane needs</h2>
            <p className="mt-3 text-muted-foreground">Built on the same architectural patterns as Auth0, Okta, and Cognito.</p>
          </div>
          <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((f) => (
              <Card key={f.title}>
                <CardHeader>
                  <div className="mb-2 w-fit rounded-lg bg-accent p-2 text-accent-foreground">
                    <f.icon className="h-5 w-5" />
                  </div>
                  <CardTitle>{f.title}</CardTitle>
                  <CardDescription>{f.description}</CardDescription>
                </CardHeader>
              </Card>
            ))}
          </div>
        </div>
      </section>

      <section className="py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid items-center gap-10 lg:grid-cols-2">
            <div>
              <h2 className="text-3xl font-semibold tracking-tight">Enterprise security, from the ground up</h2>
              <p className="mt-3 text-muted-foreground">
                Argon2id password hashing, RS256-signed JWTs, rotating refresh tokens with reuse detection, and an
                append-only audit trail — every privileged action is attributable to who, what, when, and from where.
              </p>
              <ul className="mt-6 space-y-3 text-sm">
                {['Refresh-token rotation with automatic theft detection', 'Argon2id password hashing', 'Per-organization password & session policies', 'Full audit trail for SOC2 readiness'].map((item) => (
                  <li key={item} className="flex items-start gap-2">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-success" /> {item}
                  </li>
                ))}
              </ul>
            </div>
            <Card>
              <CardContent className="p-8">
                <div className="space-y-4 font-mono text-xs">
                  <div className="rounded-md bg-muted p-3">POST /api/v1/auth/login</div>
                  <div className="rounded-md bg-muted p-3">202 {'{ mfaRequired: true }'}</div>
                  <div className="rounded-md bg-muted p-3">POST /api/v1/auth/mfa/verify</div>
                  <div className="rounded-md bg-primary/10 p-3 text-primary">200 {'{ accessToken, user }'}</div>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </section>

      <section id="pricing" className="border-t border-border bg-muted/30 py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <h2 className="text-3xl font-semibold tracking-tight">Pricing that scales with you</h2>
          </div>
          <div className="mt-12 grid gap-6 lg:grid-cols-3">
            {PRICING.map((tier) => (
              <Card key={tier.name} className={tier.highlighted ? 'border-primary shadow-md' : ''}>
                <CardHeader>
                  <CardTitle className="flex items-center justify-between">
                    {tier.name}
                    {tier.highlighted && <span className="rounded-full bg-primary px-2 py-0.5 text-xs text-primary-foreground">Popular</span>}
                  </CardTitle>
                  <p className="text-3xl font-semibold">{tier.price}<span className="text-sm font-normal text-muted-foreground">{tier.price !== 'Custom' ? '/mo' : ''}</span></p>
                  <CardDescription>{tier.description}</CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  {tier.features.map((f) => (
                    <div key={f} className="flex items-center gap-2 text-sm">
                      <Check className="h-4 w-4 text-success" /> {f}
                    </div>
                  ))}
                  <Button className="mt-4 w-full" variant={tier.highlighted ? 'default' : 'outline'} asChild>
                    <Link to="/register">Get started</Link>
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      <section className="py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid gap-6 lg:grid-cols-3">
            {TESTIMONIALS.map((t) => (
              <Card key={t.author}>
                <CardContent className="p-6">
                  <p className="text-sm italic text-foreground">"{t.quote}"</p>
                  <p className="mt-4 text-xs font-medium text-muted-foreground">{t.author}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      <section className="border-t border-border py-16">
        <div className="mx-auto max-w-7xl px-4 text-center sm:px-6 lg:px-8">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Trusted by teams building on</p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-x-10 gap-y-4 text-lg font-semibold text-muted-foreground/70">
            {INTEGRATIONS.map((name) => (
              <span key={name}>{name}</span>
            ))}
          </div>
        </div>
      </section>

      <section id="faq" className="border-t border-border bg-muted/30 py-20">
        <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8">
          <h2 className="text-center text-3xl font-semibold tracking-tight">Frequently asked questions</h2>
          <div className="mt-10 divide-y divide-border rounded-lg border border-border">
            {FAQS.map((item) => (
              <details key={item.q} className="group p-5">
                <summary className="flex cursor-pointer list-none items-center justify-between font-medium">
                  {item.q}
                  <ChevronDown className="h-4 w-4 text-muted-foreground transition-transform group-open:rotate-180" />
                </summary>
                <p className="mt-3 text-sm text-muted-foreground">{item.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
