import { useQuery } from '@tanstack/react-query';
import { CreditCard, ReceiptText } from 'lucide-react';
import { Link } from 'react-router-dom';
import { PageHeader } from '@/components/page-header';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/empty-state';
import { PageSpinner } from '@/components/spinner';
import { billingApi } from '@/api/billing';

export function AdminBillingPage() {
  const { data, isLoading } = useQuery({ queryKey: ['billing'], queryFn: () => billingApi.get() });
  const { data: invoices } = useQuery({ queryKey: ['billing', 'invoices'], queryFn: () => billingApi.invoices() });

  return (
    <div>
      <PageHeader
        title="Billing"
        description="Current plan and invoice history for this organization."
        actions={<Button variant="outline" asChild><Link to="/admin/subscriptions"><CreditCard className="h-4 w-4" /> Manage plan</Link></Button>}
      />

      <Card className="max-w-lg">
        <CardContent className="p-6">
          {isLoading ? (
            <PageSpinner />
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

      <Card className="mt-6">
        <CardHeader>
          <CardTitle>Invoices</CardTitle>
        </CardHeader>
        <CardContent>
          {!invoices?.data.length ? (
            <EmptyState icon={ReceiptText} title="No invoices yet" description="This organization has not been billed yet." />
          ) : (
            <p className="text-sm text-muted-foreground">{invoices.data.length} invoices</p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
