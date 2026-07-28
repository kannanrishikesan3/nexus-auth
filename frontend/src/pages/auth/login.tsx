import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import { ShieldCheck, Fingerprint } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/checkbox';
import { Field } from '@/components/field';
import { Separator } from '@/components/ui/separator';
import { useAuth, ADMIN_ROLES } from '@/context/auth-context';
import { authApi } from '@/api/auth';
import { ApiError } from '@/lib/api-client';
import { passkeysSupported, passkeyErrorMessage } from '@/api/passkeys';

const schema = z.object({
  email: z.string().trim().email('Enter a valid email'),
  password: z.string().min(1, 'Password is required'),
  rememberMe: z.boolean().optional().default(false),
});
type FormValues = z.infer<typeof schema>;

const SOCIAL_PROVIDERS = ['google', 'github', 'microsoft'] as const;

export function LoginPage() {
  const { login, loginWithPasskey } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const returnTo = searchParams.get('returnTo');
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { rememberMe: false },
  });
  const [checked, setChecked] = useState(false);

  const [passkeyPending, setPasskeyPending] = useState(false);

  /** Where a successful login lands. Shared so the passkey path can never drift from the password path. */
  function goAfterLogin(result: { user: { roles: string[] } }) {
    const isAdmin = result.user.roles.some((r) => ADMIN_ROLES.includes(r));
    navigate(returnTo ?? (isAdmin ? '/admin/dashboard' : '/dashboard'), { replace: true });
  }

  async function onPasskeyLogin() {
    setPasskeyPending(true);
    try {
      const result = await loginWithPasskey();
      goAfterLogin(result);
    } catch (err) {
      toast.error(
        err instanceof ApiError ? err.message : passkeyErrorMessage(err, 'Passkey sign-in failed.'),
      );
    } finally {
      setPasskeyPending(false);
    }
  }

  async function onSubmit(values: FormValues) {
    try {
      const result = await login(values.email, values.password, checked);
      if (result.mfaRequired) {
        navigate('/mfa-challenge', { state: { mfaToken: result.mfaToken, returnTo } });
        return;
      }
      goAfterLogin(result);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Login failed. Please try again.');
    }
  }

  return (
    <div className="flex min-h-[calc(100dvh-4rem)] items-center justify-center px-4 py-12">
      <Card className="w-full max-w-sm">
        <CardHeader className="items-center text-center">
          <ShieldCheck className="mb-1 h-6 w-6 text-primary" />
          <CardTitle>Log in to Nexus Identity</CardTitle>
          <CardDescription>Enter your credentials to access your dashboard.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
            <Field label="Email" htmlFor="email" error={errors.email?.message}>
              <Input id="email" type="email" autoComplete="email" {...register('email')} />
            </Field>
            <Field label="Password" htmlFor="password" error={errors.password?.message}>
              <Input id="password" type="password" autoComplete="current-password" {...register('password')} />
            </Field>
            <div className="flex items-center justify-between text-sm">
              <label className="flex items-center gap-2">
                <Checkbox checked={checked} onCheckedChange={(v) => setChecked(v === true)} /> Remember me
              </label>
              <Link to="/forgot-password" className="text-primary hover:underline">Forgot password?</Link>
            </div>
            <Button type="submit" disabled={isSubmitting} className="mt-1">
              {isSubmitting ? 'Logging in…' : 'Log in'}
            </Button>
          </form>

          {/* No email needed: the browser offers whichever passkey it holds for this site, so this
              is a complete sign-in on its own — and one that can't be phished, because the
              signature is bound to the origin the browser actually connected to. */}
          {passkeysSupported() && (
            <>
              <div className="my-5 flex items-center gap-3 text-xs text-muted-foreground">
                <Separator className="flex-1" /> or <Separator className="flex-1" />
              </div>
              <Button variant="outline" className="w-full" onClick={onPasskeyLogin} disabled={passkeyPending}>
                <Fingerprint className="h-4 w-4" />
                {passkeyPending ? 'Waiting for your device…' : 'Sign in with a passkey'}
              </Button>
            </>
          )}

          <div className="my-5 flex items-center gap-3 text-xs text-muted-foreground">
            <Separator className="flex-1" /> or continue with <Separator className="flex-1" />
          </div>

          <div className="grid grid-cols-3 gap-2">
            {SOCIAL_PROVIDERS.map((provider) => (
              <Button key={provider} variant="outline" size="sm" className="capitalize" onClick={() => { window.location.href = authApi.oauthUrl(provider); }}>
                {provider}
              </Button>
            ))}
          </div>

          <p className="mt-6 text-center text-sm text-muted-foreground">
            No account? <Link to="/register" className="text-primary hover:underline">Register</Link>
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
