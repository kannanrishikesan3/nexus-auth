import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { PageHeader } from '@/components/page-header';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Field } from '@/components/field';
import { Button } from '@/components/ui/button';
import { PageSpinner } from '@/components/spinner';
import { sessionPolicyApi } from '@/api/policies';
import { ApiError } from '@/lib/api-client';

interface FormValues {
  accessTokenTtlMinutes: number;
  refreshTokenTtlDays: number;
  idleTimeoutMinutes: number;
  concurrentSessionLimit: number | null;
}

export function SessionPoliciesPage() {
  const queryClient = useQueryClient();
  const { data, isLoading } = useQuery({ queryKey: ['admin', 'session-policy'], queryFn: () => sessionPolicyApi.get() });
  const { register, handleSubmit, reset, formState: { isDirty, isSubmitting } } = useForm<FormValues>();

  useEffect(() => {
    if (data) reset(data);
  }, [data, reset]);

  const mutation = useMutation({
    mutationFn: (values: FormValues) => sessionPolicyApi.update(values),
    onSuccess: (updated) => {
      toast.success('Session policy saved.');
      queryClient.setQueryData(['admin', 'session-policy'], updated);
      reset(updated);
    },
    onError: (err) => toast.error(err instanceof ApiError ? err.message : 'Could not save policy.'),
  });

  return (
    <div>
      <PageHeader title="Session Policies" description="Token lifetimes and concurrency limits for this organization." />
      <Card className="max-w-xl">
        <CardHeader>
          <CardTitle>Token lifetimes</CardTitle>
          <CardDescription>Changes take effect for sessions created after saving.</CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <PageSpinner />
          ) : (
            <form onSubmit={handleSubmit((v) => mutation.mutate(v))} className="flex flex-col gap-5">
              <Field label="Access token TTL (minutes)" htmlFor="accessTokenTtlMinutes">
                <Input id="accessTokenTtlMinutes" type="number" min={1} max={1440} {...register('accessTokenTtlMinutes', { valueAsNumber: true })} />
              </Field>
              <Field label="Refresh token TTL (days)" htmlFor="refreshTokenTtlDays">
                <Input id="refreshTokenTtlDays" type="number" min={1} max={365} {...register('refreshTokenTtlDays', { valueAsNumber: true })} />
              </Field>
              <Field label="Idle timeout (minutes)" htmlFor="idleTimeoutMinutes">
                <Input id="idleTimeoutMinutes" type="number" min={1} max={10080} {...register('idleTimeoutMinutes', { valueAsNumber: true })} />
              </Field>
              <Field label="Concurrent session limit" htmlFor="concurrentSessionLimit" hint="Leave blank for unlimited.">
                <Input id="concurrentSessionLimit" type="number" min={1} {...register('concurrentSessionLimit', { valueAsNumber: true })} />
              </Field>
              <Button type="submit" className="mt-2 w-fit" disabled={!isDirty || isSubmitting}>
                {isSubmitting ? 'Saving…' : 'Save changes'}
              </Button>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
