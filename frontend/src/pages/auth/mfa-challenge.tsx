import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import { ShieldCheck } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Field } from '@/components/field';
import { useAuth, ADMIN_ROLES } from '@/context/auth-context';
import { ApiError } from '@/lib/api-client';

const schema = z.object({ code: z.string().min(6, 'Enter your 6-digit code or a 10-character recovery code').max(10) });
type FormValues = z.infer<typeof schema>;

export function MfaChallengePage() {
  const { completeMfa } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const state = location.state as { mfaToken?: string; returnTo?: string } | null;
  const [usingRecoveryCode, setUsingRecoveryCode] = useState(false);
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<FormValues>({ resolver: zodResolver(schema) });

  if (!state?.mfaToken) {
    navigate('/login', { replace: true });
    return null;
  }

  async function onSubmit(values: FormValues) {
    try {
      const user = await completeMfa(state!.mfaToken!, values.code);
      const isAdmin = user.roles.some((r) => ADMIN_ROLES.includes(r));
      navigate(state?.returnTo ?? (isAdmin ? '/admin/dashboard' : '/dashboard'), { replace: true });
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Verification failed.');
    }
  }

  return (
    <div className="flex min-h-[calc(100dvh-4rem)] items-center justify-center px-4 py-12">
      <Card className="w-full max-w-sm">
        <CardHeader className="items-center text-center">
          <ShieldCheck className="mb-1 h-6 w-6 text-primary" />
          <CardTitle>Two-factor verification</CardTitle>
          <CardDescription>
            {usingRecoveryCode ? 'Enter one of your 10-character recovery codes.' : 'Enter the 6-digit code from your authenticator app.'}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
            <Field label={usingRecoveryCode ? 'Recovery code' : 'Verification code'} htmlFor="code" error={errors.code?.message}>
              <Input id="code" autoFocus inputMode={usingRecoveryCode ? 'text' : 'numeric'} {...register('code')} />
            </Field>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? 'Verifying…' : 'Verify'}
            </Button>
          </form>
          <button
            type="button"
            className="mt-4 w-full text-center text-sm text-muted-foreground hover:text-foreground hover:underline"
            onClick={() => setUsingRecoveryCode((v) => !v)}
          >
            {usingRecoveryCode ? 'Use authenticator code instead' : "Lost your device? Use a recovery code"}
          </button>
        </CardContent>
      </Card>
    </div>
  );
}
