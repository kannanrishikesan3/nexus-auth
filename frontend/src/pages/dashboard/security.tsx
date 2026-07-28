import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useMutation, useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ShieldCheck, ShieldOff, KeyRound } from 'lucide-react';
import { PageHeader } from '@/components/page-header';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Field } from '@/components/field';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { authApi } from '@/api/auth';
import { mfaApi } from '@/api/mfa';
import { useAuth } from '@/hooks/use-auth';
import { PasskeysCard } from './passkeys-card';
import { ApiError } from '@/lib/api-client';

const passwordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Required'),
    newPassword: z.string().min(12, 'At least 12 characters'),
    confirmPassword: z.string(),
  })
  .refine((d) => d.newPassword === d.confirmPassword, { message: 'Passwords do not match', path: ['confirmPassword'] });
type PasswordForm = z.infer<typeof passwordSchema>;

export function SecurityPage() {
  const { user, refreshCurrentUser } = useAuth();
  const [enrollStep, setEnrollStep] = useState<'idle' | 'scan' | 'codes'>('idle');
  const [enrollment, setEnrollment] = useState<{ secret: string; otpauthUrl: string; qrCodeDataUrl: string } | null>(null);
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
  const [confirmCode, setConfirmCode] = useState('');
  const [disableOpen, setDisableOpen] = useState(false);
  const [disablePassword, setDisablePassword] = useState('');

  const { data: recoveryInfo } = useQuery({
    queryKey: ['mfa', 'recovery-count'],
    queryFn: () => mfaApi.recoveryCodeCount(),
    enabled: !!user?.mfaEnabled,
  });

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<PasswordForm>({ resolver: zodResolver(passwordSchema) });

  async function onChangePassword(values: PasswordForm) {
    try {
      await authApi.changePassword(values);
      toast.success('Password changed. Other sessions have been signed out.');
      reset();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Could not change password.');
    }
  }

  const startEnroll = useMutation({
    mutationFn: () => mfaApi.enable(),
    onSuccess: (data) => {
      setEnrollment(data);
      setEnrollStep('scan');
    },
    onError: (err) => toast.error(err instanceof ApiError ? err.message : 'Could not start MFA enrollment.'),
  });

  const confirmEnroll = useMutation({
    mutationFn: () => mfaApi.confirm(confirmCode),
    onSuccess: async (data) => {
      setRecoveryCodes(data.recoveryCodes);
      setEnrollStep('codes');
      await refreshCurrentUser();
    },
    onError: (err) => toast.error(err instanceof ApiError ? err.message : 'Invalid code.'),
  });

  const disableMfa = useMutation({
    mutationFn: () => mfaApi.disable(disablePassword),
    onSuccess: async () => {
      toast.success('MFA disabled.');
      setDisableOpen(false);
      setDisablePassword('');
      await refreshCurrentUser();
    },
    onError: (err) => toast.error(err instanceof ApiError ? err.message : 'Incorrect password.'),
  });

  const regenerateCodes = useMutation({
    mutationFn: () => mfaApi.regenerateRecoveryCodes(),
    onSuccess: (data) => {
      setRecoveryCodes(data.recoveryCodes);
      setEnrollStep('codes');
    },
    onError: (err) => toast.error(err instanceof ApiError ? err.message : 'Could not regenerate codes.'),
  });

  if (!user) return null;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Security" description="Manage your password and multi-factor authentication." />

      {/* Explains an otherwise baffling redirect: the org turned on "Require MFA for admin roles"
          (Admin → Auth Settings) and this account holds one of those roles. */}
      {user?.mfaEnrollmentRequired && (
        <div className="flex items-start gap-3 rounded-lg border border-amber-500/40 bg-amber-500/10 p-4">
          <ShieldOff className="mt-0.5 h-5 w-5 shrink-0 text-amber-500" />
          <div className="text-sm">
            <p className="font-semibold">Two-factor authentication is required for your role</p>
            <p className="mt-1 text-muted-foreground">
              Your organization requires MFA for administrative accounts. Set it up below to get back to the rest of your
              account — until then, this is the only page available to you.
            </p>
          </div>
        </div>
      )}

      <Card className="max-w-xl">
        <CardHeader>
          <CardTitle>Change password</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit(onChangePassword)} className="flex flex-col gap-4">
            <Field label="Current password" htmlFor="currentPassword" error={errors.currentPassword?.message}>
              <Input id="currentPassword" type="password" {...register('currentPassword')} />
            </Field>
            <Field label="New password" htmlFor="newPassword" error={errors.newPassword?.message} hint="At least 12 characters.">
              <Input id="newPassword" type="password" {...register('newPassword')} />
            </Field>
            <Field label="Confirm new password" htmlFor="confirmPassword" error={errors.confirmPassword?.message}>
              <Input id="confirmPassword" type="password" {...register('confirmPassword')} />
            </Field>
            <Button type="submit" disabled={isSubmitting} className="w-fit">
              {isSubmitting ? 'Changing…' : 'Change password'}
            </Button>
          </form>
        </CardContent>
      </Card>

      <PasskeysCard />

      <Card className="max-w-xl">
        <CardHeader className="flex-row items-center justify-between space-y-0">
          <div>
            <CardTitle>Multi-factor authentication</CardTitle>
            <CardDescription>
              An authenticator app. Weaker than a passkey — a code can be read out to a convincing
              fake site, where a passkey cannot.
            </CardDescription>
          </div>
          <Badge variant={user.mfaEnabled ? 'success' : 'secondary'}>{user.mfaEnabled ? 'Enabled' : 'Disabled'}</Badge>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {!user.mfaEnabled && enrollStep === 'idle' && (
            <Button onClick={() => startEnroll.mutate()} disabled={startEnroll.isPending} className="w-fit">
              <ShieldCheck className="h-4 w-4" /> Enable MFA
            </Button>
          )}

          {enrollStep === 'scan' && enrollment && (
            <div className="flex flex-col items-start gap-3">
              <p className="text-sm text-muted-foreground">Scan this QR code with your authenticator app, then enter the 6-digit code.</p>
              <img src={enrollment.qrCodeDataUrl} alt="MFA QR code" className="h-40 w-40 rounded-md border border-border" />
              <p className="font-mono text-xs text-muted-foreground">Manual key: {enrollment.secret}</p>
              <div className="flex items-end gap-2">
                <Field label="Verification code" htmlFor="confirm-code">
                  <Input id="confirm-code" value={confirmCode} onChange={(e) => setConfirmCode(e.target.value)} maxLength={6} className="w-32" />
                </Field>
                <Button onClick={() => confirmEnroll.mutate()} disabled={confirmEnroll.isPending}>
                  Confirm
                </Button>
              </div>
            </div>
          )}

          {enrollStep === 'codes' && recoveryCodes && (
            <div className="flex flex-col gap-3">
              <p className="text-sm font-medium">Save your recovery codes</p>
              <p className="text-sm text-muted-foreground">
                Each code can be used once to sign in if you lose access to your authenticator. They will not be shown again.
              </p>
              <div className="grid grid-cols-2 gap-2 rounded-md border border-border bg-muted p-4 font-mono text-sm">
                {recoveryCodes.map((code) => (
                  <span key={code}>{code}</span>
                ))}
              </div>
              <Button className="w-fit" onClick={() => setEnrollStep('idle')}>
                I've saved these codes
              </Button>
            </div>
          )}

          {user.mfaEnabled && enrollStep === 'idle' && (
            <div className="flex flex-wrap items-center gap-3">
              <span className="flex items-center gap-1.5 text-sm text-muted-foreground">
                <KeyRound className="h-4 w-4" /> {recoveryInfo?.remaining ?? '—'} recovery codes remaining
              </span>
              <Button variant="outline" size="sm" onClick={() => regenerateCodes.mutate()} disabled={regenerateCodes.isPending}>
                Regenerate recovery codes
              </Button>
              <Button variant="destructive" size="sm" onClick={() => setDisableOpen(true)}>
                <ShieldOff className="h-4 w-4" /> Disable MFA
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={disableOpen} onOpenChange={setDisableOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Disable MFA</DialogTitle>
            <DialogDescription>Confirm your password to disable multi-factor authentication.</DialogDescription>
          </DialogHeader>
          <Field label="Password" htmlFor="disable-password">
            <Input id="disable-password" type="password" value={disablePassword} onChange={(e) => setDisablePassword(e.target.value)} />
          </Field>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDisableOpen(false)}>Cancel</Button>
            <Button variant="destructive" onClick={() => disableMfa.mutate()} disabled={disableMfa.isPending || !disablePassword}>
              Disable MFA
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
