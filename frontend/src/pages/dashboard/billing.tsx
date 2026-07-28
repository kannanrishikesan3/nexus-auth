import { useQuery } from '@tanstack/react-query';
import { CreditCard, ShieldOff } from 'lucide-react';
import { PageHeader } from '@/components/page-header';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/empty-state';
import { PageSpinner } from '@/components/spinner';
import { billingApi } from '@/api/billing';

export function DashboardBillingPage() {
  const { data, isLoading, isError } = useQuery({ queryKey: ['billing'], queryFn: () => billingApi.get() });

  return (
    <div>
      <PageHeader title="Billing" description="Your organization's current plan." />
      <Card className="max-w-lg">
        <CardContent className="p-6">
          {isLoading ? (
            <PageSpinner />
          ) : isError ? (
            <EmptyState icon={ShieldOff} title="No access to billing" description="Ask an organization admin for billing visibility." />
          ) : (
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Current plan</p>
                <p className="text-2xl font-semibold capitalize">{data?.plan}</p>
              </div>
              <Badge variant={data?.status === 'active' ? 'success' : 'destructive'}>{data?.status}</Badge>
            </div>
          )}
        </CardContent>
      </Card>
      <p className="mt-3 flex items-center gap-1.5 text-xs text-muted-foreground">
        <CreditCard className="h-3.5 w-3.5" /> Plan changes are managed from the Admin Console.
      </p>
    </div>
  );
}
