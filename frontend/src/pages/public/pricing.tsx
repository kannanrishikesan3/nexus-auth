import { Link } from 'react-router-dom';
import { Check } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { PageHeader } from '@/components/page-header';

const PRICING = [
  { name: 'Free', price: '$0', description: 'For side projects and evaluation.', features: ['Up to 1,000 MAUs', 'Email/password + social login', 'Community support'], highlighted: false },
  { name: 'Pro', price: '$49', description: 'For growing products.', features: ['Up to 25,000 MAUs', 'MFA & organizations', 'Audit logs', 'Webhooks & API keys', 'Priority support'], highlighted: true },
  { name: 'Enterprise', price: 'Custom', description: 'For regulated, large-scale platforms.', features: ['Unlimited MAUs', 'Advanced RBAC', 'SLA & dedicated support', 'Compliance reporting'], highlighted: false },
];

export function PricingPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:px-8">
      <PageHeader title="Pricing" description="Simple per-tenant pricing. Every tier runs on infrastructure you control." />
      <div className="grid gap-6 lg:grid-cols-3">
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
  );
}
