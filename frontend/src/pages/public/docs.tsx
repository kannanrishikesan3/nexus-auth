import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { PageHeader } from '@/components/page-header';

const ENDPOINTS = [
  { method: 'POST', path: '/api/v1/auth/register', description: 'Create an account and send a verification email.' },
  { method: 'POST', path: '/api/v1/auth/login', description: 'Authenticate with email/password. Returns an access token or an MFA challenge.' },
  { method: 'POST', path: '/api/v1/auth/refresh', description: 'Rotate the refresh cookie and mint a new access token.' },
  { method: 'GET', path: '/api/v1/me', description: 'Return the authenticated user, including resolved roles and permissions.' },
  { method: 'GET', path: '/api/v1/admin/users', description: 'List users in the caller’s organization (requires users:read).' },
];

export function DocsPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-16 sm:px-6 lg:px-8">
      <PageHeader title="Documentation" description="A quick tour of the API. Full interactive reference lives at /api/v1/docs (Swagger)." />
      <Card>
        <CardHeader>
          <CardTitle>Authentication</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm text-muted-foreground">
          <p>
            All authenticated requests carry <code className="rounded bg-muted px-1 py-0.5 text-foreground">Authorization: Bearer &lt;access token&gt;</code>.
            Access tokens are short-lived (15 minutes); the SDK/browser client refreshes them transparently using an
            httpOnly refresh cookie scoped to <code className="rounded bg-muted px-1 py-0.5 text-foreground">/api/v1/auth</code>.
          </p>
        </CardContent>
      </Card>

      <Card className="mt-6">
        <CardHeader>
          <CardTitle>Core endpoints</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="divide-y divide-border">
            {ENDPOINTS.map((e) => (
              <div key={e.path} className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:gap-4">
                <span className="w-16 shrink-0 rounded bg-accent px-2 py-0.5 text-center text-xs font-semibold text-accent-foreground">{e.method}</span>
                <code className="text-sm">{e.path}</code>
                <span className="text-sm text-muted-foreground">{e.description}</span>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
