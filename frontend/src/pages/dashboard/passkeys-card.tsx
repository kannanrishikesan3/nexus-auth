import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Fingerprint, Trash2, Pencil, Cloud, Smartphone, Check, X } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Spinner } from '@/components/spinner';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { passkeysApi, passkeysSupported, passkeyErrorMessage, type PasskeyRow } from '@/api/passkeys';
import { useAuth } from '@/hooks/use-auth';
import { ApiError } from '@/lib/api-client';

/**
 * Passkey management.
 *
 * Placed above MFA on the Security page deliberately: a passkey is the stronger option and should be
 * the one people reach for. A TOTP code can be typed into a convincing fake site and relayed within
 * its 30-second window; a passkey signature is bound to the origin the browser actually connected
 * to, so a look-alike domain gets nothing it can use.
 */
export function PasskeysCard() {
  const queryClient = useQueryClient();
  const { refreshCurrentUser } = useAuth();
  const supported = passkeysSupported();

  const { data, isLoading } = useQuery({
    queryKey: ['me', 'passkeys'],
    queryFn: () => passkeysApi.list(),
    enabled: supported,
  });

  const [renaming, setRenaming] = useState<PasskeyRow | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [deleting, setDeleting] = useState<PasskeyRow | null>(null);

  function invalidate() {
    queryClient.invalidateQueries({ queryKey: ['me', 'passkeys'] });
    // The tenant's "Require MFA for admin roles" gate is satisfied by a passkey, so adding or
    // removing one can change what the rest of the app lets this person reach.
    void refreshCurrentUser();
  }

  const add = useMutation({
    mutationFn: () => passkeysApi.register(),
    onSuccess: (created) => {
      toast.success(`"${created.name}" added.`);
      invalidate();
    },
    onError: (err) =>
      toast.error(
        err instanceof ApiError ? err.message : passkeyErrorMessage(err, 'Could not add this passkey.'),
      ),
  });

  const rename = useMutation({
    mutationFn: (vars: { id: number; name: string }) => passkeysApi.rename(vars.id, vars.name),
    onSuccess: () => {
      setRenaming(null);
      invalidate();
    },
    onError: (err) => toast.error(err instanceof ApiError ? err.message : 'Could not rename this passkey.'),
  });

  const remove = useMutation({
    mutationFn: (id: number) => passkeysApi.remove(id),
    onSuccess: () => {
      toast.success('Passkey removed.');
      setDeleting(null);
      invalidate();
    },
    onError: (err) => toast.error(err instanceof ApiError ? err.message : 'Could not remove this passkey.'),
  });

  const rows = data?.data ?? [];

  return (
    <Card className="max-w-xl">
      <CardHeader className="flex-row items-start justify-between space-y-0">
        <div>
          <CardTitle className="flex items-center gap-2">
            <Fingerprint className="h-4 w-4" /> Passkeys
          </CardTitle>
          <CardDescription>
            Sign in with your fingerprint, face, screen lock or a security key — no password to type or
            steal. Passkeys cannot be phished: they only work on this site's real address.
          </CardDescription>
        </div>
        {rows.length > 0 && <Badge variant="success">{rows.length} registered</Badge>}
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {!supported ? (
          <p className="text-sm text-muted-foreground">
            This browser doesn't support passkeys. Try a current version of Chrome, Safari, Edge or Firefox.
          </p>
        ) : isLoading ? (
          <Spinner />
        ) : (
          <>
            {rows.length > 0 && (
              <ul className="divide-y divide-border">
                {rows.map((passkey) => (
                  <li key={passkey.id} className="flex items-center justify-between gap-3 py-3">
                    <div className="min-w-0">
                      {renaming?.id === passkey.id ? (
                        <div className="flex items-center gap-1.5">
                          <Input
                            autoFocus
                            value={renameValue}
                            onChange={(e) => setRenameValue(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') rename.mutate({ id: passkey.id, name: renameValue });
                              if (e.key === 'Escape') setRenaming(null);
                            }}
                            className="h-8 w-48"
                          />
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-8 w-8"
                            onClick={() => rename.mutate({ id: passkey.id, name: renameValue })}
                            disabled={rename.isPending}
                          >
                            <Check className="h-3.5 w-3.5" />
                          </Button>
                          <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => setRenaming(null)}>
                            <X className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      ) : (
                        <p className="flex items-center gap-2 truncate font-medium">
                          {passkey.name}
                          {/* Synced vs device-bound is the difference between "recoverable if this
                              laptop dies" and "gone with it", so it's worth showing plainly. */}
                          {passkey.backedUp ? (
                            <span className="flex items-center gap-1 text-xs font-normal text-muted-foreground">
                              <Cloud className="h-3 w-3" /> synced
                            </span>
                          ) : (
                            <span className="flex items-center gap-1 text-xs font-normal text-muted-foreground">
                              <Smartphone className="h-3 w-3" /> this device only
                            </span>
                          )}
                        </p>
                      )}
                      <p className="text-xs text-muted-foreground">
                        Added {new Date(passkey.createdAt).toLocaleDateString()}
                        {passkey.lastUsedAt
                          ? ` · last used ${new Date(passkey.lastUsedAt).toLocaleDateString()}`
                          : ' · never used'}
                      </p>
                    </div>
                    <div className="flex shrink-0 gap-1">
                      <Button
                        size="icon"
                        variant="ghost"
                        title="Rename"
                        onClick={() => {
                          setRenaming(passkey);
                          setRenameValue(passkey.name);
                        }}
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button size="icon" variant="ghost" title="Remove" onClick={() => setDeleting(passkey)}>
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            )}

            <Button onClick={() => add.mutate()} disabled={add.isPending} className="w-fit">
              <Fingerprint className="h-4 w-4" />
              {add.isPending ? 'Waiting for your device…' : rows.length ? 'Add another passkey' : 'Add a passkey'}
            </Button>

            {rows.length === 1 && !rows[0].backedUp && (
              <p className="text-sm text-amber-500">
                This passkey lives only on this device. Add a second one — a phone, or a security key — so
                losing it doesn't lock you out.
              </p>
            )}
          </>
        )}
      </CardContent>

      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(open) => !open && setDeleting(null)}
        title={`Remove "${deleting?.name}"?`}
        description="You won't be able to sign in with this device again until you register it a second time."
        confirmLabel="Remove passkey"
        destructive
        loading={remove.isPending}
        onConfirm={() => deleting && remove.mutate(deleting.id)}
      />
    </Card>
  );
}
