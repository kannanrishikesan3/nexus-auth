import { KeyRound, ShieldCheck, Users, Fingerprint, Webhook, BarChart3, Bell, Smartphone, Building2 } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { PageHeader } from '@/components/page-header';

const SECTIONS = [
  { icon: KeyRound, title: 'Authentication', items: ['Email/password with email verification', 'Magic link & OTP passwordless login', 'Google, GitHub, Microsoft, Apple, LinkedIn, Facebook', 'Remember-me sessions with rotating refresh tokens'] },
  { icon: ShieldCheck, title: 'Security', items: ['Argon2id password hashing', 'TOTP MFA with recovery codes', 'Refresh-token reuse detection', 'Configurable lockout & password policies'] },
  { icon: Users, title: 'Authorization', items: ['Role-based access control', 'Organization-scoped permissions', 'Direct per-user permission overrides', 'Eight-tier default role ladder'] },
  { icon: Building2, title: 'Multi-tenancy', items: ['Organizations with member management', 'Per-organization identity providers', 'Per-organization password/session policy'] },
  { icon: Webhook, title: 'Developer platform', items: ['Scoped API keys', 'Signed webhooks with delivery events', 'OpenAPI/Swagger documentation'] },
  { icon: BarChart3, title: 'Observability', items: ['Append-only audit log', 'Security event log', 'Adoption & login analytics'] },
  { icon: Bell, title: 'Communications', items: ['Email & SMS notification templates', 'Queued, retryable delivery'] },
  { icon: Smartphone, title: 'Self-service', items: ['Active session & device management', 'Logout current device or everywhere'] },
  { icon: Fingerprint, title: 'Compliance-ready', items: ['Actor + target on every privileged action', 'Foundation for SOC2 reporting'] },
];

export function FeaturesPage() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
      <PageHeader title="Features" description="Everything an Auth0-class identity plane needs, organized by capability." />
      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {SECTIONS.map((s) => (
          <Card key={s.title}>
            <CardHeader>
              <div className="mb-2 w-fit rounded-lg bg-accent p-2 text-accent-foreground">
                <s.icon className="h-5 w-5" />
              </div>
              <CardTitle>{s.title}</CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="space-y-2 text-sm text-muted-foreground">
                {s.items.map((item) => (
                  <li key={item}>• {item}</li>
                ))}
              </ul>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
