import { PageHeader } from '@/components/page-header';
import { Card, CardContent } from '@/components/ui/card';

export function AboutPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6 lg:px-8">
      <PageHeader title="About Nexus Identity" description="Why we built a self-hosted alternative to Auth0, Okta, and Cognito." />
      <Card>
        <CardContent className="space-y-4 p-6 text-sm leading-relaxed text-muted-foreground">
          <p>
            Companies building B2B/B2C SaaS re-implement the same hard problems — password hashing, JWT rotation, MFA,
            session revocation, RBAC — badly, once per product. Buying a hosted identity provider is expensive at scale
            and cedes control of the identity data plane, which is a real concern for regulated customers.
          </p>
          <p>
            Nexus Identity exists so a platform team can run one identity service behind every internal and external
            product, on infrastructure they already own: MySQL, Redis, and a Node.js API tier.
          </p>
          <p>
            The design borrows deliberately from the platforms that got this right first — Auth0's Universal Login and
            extensibility pipeline, Okta's organization-scoped RBAC, Clerk's polished session UX, Cognito's clean
            separation between authentication and authorization tokens.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
