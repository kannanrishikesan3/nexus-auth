import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Check } from 'lucide-react';
import { PageHeader } from '@/components/page-header';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { PageSpinner } from '@/components/spinner';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { billingApi } from '@/api/billing';
import type { Organization } from '@/api/types';
import { ApiError } from '@/lib/api-client';

const PLANS: { id: Organization['plan']; name: string; price: string; features: string[] }[] = [
  { id: 'free', name: 'Free', price: '$0/mo', features: ['Up to 1,000 MAUs', 'Email/password + social login'] },
  { id: 'pro', name: 'Pro', price: '$49/mo', features: ['Up to 25,000 MAUs', 'MFA & organizations', 'Audit logs'] },
  { id: 'enterprise', name: 'Enterprise', price: 'Custom', features: ['Unlimited MAUs', 'Advanced RBAC', 'SLA & dedicated support'] },
];

export function SubscriptionsPage() {
  const queryClient = useQueryClient();
  const { data, isLoading } = useQuery({ queryKey: ['billing'], queryFn: () => billingApi.get() });
  const [pending, setPending] = useState<Organization['plan'] | null>(null);

  const update = useMutation({
    mutationFn: (plan: Organization['plan']) => billingApi.updateSubscription(plan),
    onSuccess: (updated) => {
      toast.success(`Plan changed to ${updated.plan}.`);
      queryClient.setQueryData(['billing'], updated);
      setPending(null);
    },
    onError: (err) => toast.error(err instanceof ApiError ? err.message : 'Could not change plan.'),
  });

  if (isLoading) return <PageSpinner />;

  return (
    <div>
      <PageHeader title="Subscriptions" description="Change this organization's plan." />
      <div className="grid gap-4 lg:grid-cols-3">
        {PLANS.map((plan) => (
          <Card key={plan.id} className={data?.plan === plan.id ? 'border-primary shadow-md' : ''}>
            <CardHeader>
              <CardTitle className="flex items-center justify-between">
                {plan.name}
                {data?.plan === plan.id && <Badge variant="default">Current</Badge>}
              </CardTitle>
              <p className="text-2xl font-semibold">{plan.price}</p>
              <CardDescription>{plan.features.join(' · ')}</CardDescription>
            </CardHeader>
            <CardContent>
              <ul className="mb-4 space-y-2 text-sm">
                {plan.features.map((f) => (
                  <li key={f} className="flex items-center gap-2"><Check className="h-4 w-4 text-success" /> {f}</li>
                ))}
              </ul>
              <Button className="w-full" variant={data?.plan === plan.id ? 'outline' : 'default'} disabled={data?.plan === plan.id} onClick={() => setPending(plan.id)}>
                {data?.plan === plan.id ? 'Current plan' : `Switch to ${plan.name}`}
              </Button>
            </CardContent>
          </Card>
        ))}
      </div>

      <ConfirmDialog
        open={!!pending}
        onOpenChange={(open) => !open && setPending(null)}
        title={`Switch to the ${pending} plan?`}
        description="This takes effect immediately for the current organization."
        confirmLabel="Confirm change"
        loading={update.isPending}
        onConfirm={() => pending && update.mutate(pending)}
      />
    </div>
  );
}
