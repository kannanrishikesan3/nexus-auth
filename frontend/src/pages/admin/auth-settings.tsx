import { useEffect } from 'react';
import { useForm, Controller } from 'react-hook-form';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { PageHeader } from '@/components/page-header';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import { Button } from '@/components/ui/button';
import { PageSpinner } from '@/components/spinner';
import { authSettingsApi } from '@/api/policies';
import { ApiError } from '@/lib/api-client';

interface FormValues {
  allowSignup: boolean;
  allowSocialLogin: boolean;
  allowPasswordlessLogin: boolean;
  requireMfaForAdmins: boolean;
}

const ROWS: { key: keyof FormValues; label: string; description: string }[] = [
  { key: 'allowSignup', label: 'Allow self-service sign-up', description: 'Let new users register without an admin invite.' },
  { key: 'allowSocialLogin', label: 'Allow social login', description: 'Enable Google/GitHub/Microsoft/Apple/LinkedIn/Facebook sign-in.' },
  { key: 'allowPasswordlessLogin', label: 'Allow passwordless login', description: 'Enable magic link and OTP sign-in.' },
  { key: 'requireMfaForAdmins', label: 'Require MFA for admin roles', description: 'Force MFA enrollment for Admin, Manager, Support, Auditor, and Developer roles.' },
];

export function AuthSettingsPage() {
  const queryClient = useQueryClient();
  const { data, isLoading } = useQuery({ queryKey: ['admin', 'auth-settings'], queryFn: () => authSettingsApi.get() });
  const { control, handleSubmit, reset, formState: { isDirty, isSubmitting } } = useForm<FormValues>();

  useEffect(() => {
    if (data) reset(data);
  }, [data, reset]);

  const mutation = useMutation({
    mutationFn: (values: FormValues) => authSettingsApi.update(values),
    onSuccess: (updated) => {
      toast.success('Authentication settings saved.');
      queryClient.setQueryData(['admin', 'auth-settings'], updated);
      reset(updated);
    },
    onError: (err) => toast.error(err instanceof ApiError ? err.message : 'Could not save settings.'),
  });

  return (
    <div>
      <PageHeader title="Authentication Settings" description="Tenant-wide toggles for how users can sign up and sign in." />
      <Card className="max-w-xl">
        <CardHeader>
          <CardTitle>Login methods</CardTitle>
          <CardDescription>Changes apply immediately to every user in this organization.</CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <PageSpinner />
          ) : (
            <form onSubmit={handleSubmit((v) => mutation.mutate(v))} className="flex flex-col gap-5">
              {ROWS.map((row) => (
                <div key={row.key} className="flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-medium">{row.label}</p>
                    <p className="text-xs text-muted-foreground">{row.description}</p>
                  </div>
                  <Controller
                    control={control}
                    name={row.key}
                    render={({ field }) => <Switch checked={field.value} onCheckedChange={field.onChange} />}
                  />
                </div>
              ))}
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
