import { useQuery } from '@tanstack/react-query';
import { PageHeader } from '@/components/page-header';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { PageSpinner } from '@/components/spinner';
import { permissionsApi } from '@/api/roles';
import type { Permission } from '@/api/types';

export function PermissionsPage() {
  const { data, isLoading } = useQuery({ queryKey: ['admin', 'permissions'], queryFn: () => permissionsApi.list() });

  const grouped = (data?.data ?? []).reduce<Record<string, Permission[]>>((acc, perm) => {
    (acc[perm.resource] ??= []).push(perm);
    return acc;
  }, {});

  return (
    <div>
      <PageHeader title="Permissions" description="The full permission catalog. Assign these to roles or directly to a user." />
      {isLoading ? (
        <PageSpinner />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Object.entries(grouped).map(([resource, perms]) => (
            <Card key={resource}>
              <CardHeader>
                <CardTitle className="capitalize">{resource.replaceAll('_', ' ')}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {perms.map((perm) => (
                  <div key={perm.id} className="text-sm">
                    <code className="rounded bg-muted px-1.5 py-0.5 text-xs">{perm.keyName}</code>
                    <p className="mt-0.5 text-xs text-muted-foreground">{perm.description}</p>
                  </div>
                ))}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
