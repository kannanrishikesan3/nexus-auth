import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Plug } from 'lucide-react';
import { PageHeader } from '@/components/page-header';
import { Card, CardContent } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import { EmptyState } from '@/components/empty-state';
import { PageSpinner } from '@/components/spinner';
import { oauthProvidersApi } from '@/api/identity-providers';
import { ApiError } from '@/lib/api-client';

export function OAuthProvidersPage() {
  const queryClient = useQueryClient();
  const { data, isLoading } = useQuery({ queryKey: ['admin', 'identity-providers'], queryFn: () => oauthProvidersApi.list() });

  const toggle = useMutation({
    mutationFn: (vars: { id: number; enabled: boolean }) => oauthProvidersApi.setEnabled(vars.id, vars.enabled),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['admin', 'identity-providers'] }),
    onError: (err) => toast.error(err instanceof ApiError ? err.message : 'Could not update provider.'),
  });

  return (
    <div>
      <PageHeader title="OAuth Providers" description="Quickly toggle configured social login providers on or off." />
      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <PageSpinner />
          ) : !data?.data.length ? (
            <div className="p-6">
              <EmptyState icon={Plug} title="No providers configured" description="Add one from Identity Providers first." />
            </div>
          ) : (
            <ul className="divide-y divide-border">
              {data.data.map((idp) => (
                <li key={idp.id} className="flex items-center justify-between p-4">
                  <span className="font-medium capitalize">{idp.provider}</span>
                  <Switch checked={idp.enabled} onCheckedChange={(checked) => toggle.mutate({ id: idp.id, enabled: checked })} />
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
