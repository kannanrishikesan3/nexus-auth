import * as React from 'react';
import { authApi, isMfaRequired } from '@/api/auth';
import { passkeysApi } from '@/api/passkeys';
import { usersApi } from '@/api/users';
import type { CurrentUser } from '@/api/types';
import { setAccessToken, SESSION_EXPIRED_EVENT } from '@/lib/token-store';

type AuthStatus = 'loading' | 'authenticated' | 'unauthenticated';

export type LoginOutcome = { mfaRequired: true; mfaToken: string } | { mfaRequired: false; user: CurrentUser };

interface AuthContextValue {
  status: AuthStatus;
  user: CurrentUser | null;
  login: (email: string, password: string, rememberMe: boolean) => Promise<LoginOutcome>;
  /**
   * Passkey sign-in. Returns the same shape as a completed password login minus the MFA branch —
   * a user-verifying passkey is already two factors and is not followed by a code prompt.
   */
  loginWithPasskey: (email?: string) => Promise<{ user: CurrentUser }>;
  completeMfa: (mfaToken: string, code: string) => Promise<CurrentUser>;
  applySession: (accessToken: string) => Promise<CurrentUser>;
  logout: () => Promise<void>;
  logoutAll: () => Promise<void>;
  refreshCurrentUser: () => Promise<void>;
  hasPermission: (permission: string) => boolean;
  isAdmin: (user: CurrentUser | null) => boolean;
  isAdminArea: () => boolean;
}

export const ADMIN_ROLES = ['super_admin', 'admin', 'manager', 'support', 'auditor', 'developer'];

const AuthContext = React.createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = React.useState<AuthStatus>('loading');
  const [user, setUser] = React.useState<CurrentUser | null>(null);

  const refreshCurrentUser = React.useCallback(async () => {
    const me = await usersApi.me();
    setUser(me);
    setStatus('authenticated');
  }, []);

  const applySession = React.useCallback(async (accessToken: string): Promise<CurrentUser> => {
    setAccessToken(accessToken);
    const me = await usersApi.me();
    setUser(me);
    setStatus('authenticated');
    return me;
  }, []);

  // Runs once at app boot — mirrors the Angular APP_INITIALIZER pattern from the design docs:
  // a page refresh shouldn't bounce an already-logged-in user back to /login.
  React.useEffect(() => {
    (async () => {
      try {
        const res = await fetch(`${import.meta.env.VITE_API_URL ?? '/api/v1'}/auth/refresh`, {
          method: 'POST',
          credentials: 'include',
        });
        if (!res.ok) throw new Error('no session');
        const data = await res.json();
        await applySession(data.accessToken);
      } catch {
        setStatus('unauthenticated');
      }
    })();
  }, [applySession]);

  React.useEffect(() => {
    const listener = () => {
      setUser(null);
      setStatus('unauthenticated');
    };
    window.addEventListener(SESSION_EXPIRED_EVENT, listener);
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, listener);
  }, []);

  const login = React.useCallback<AuthContextValue['login']>(
    async (email, password, rememberMe) => {
      const result = await authApi.login({ email, password, rememberMe });
      if (isMfaRequired(result)) return { mfaRequired: true, mfaToken: result.mfaToken };
      const user = await applySession(result.accessToken);
      return { mfaRequired: false, user };
    },
    [applySession],
  );

  const loginWithPasskey = React.useCallback<AuthContextValue['loginWithPasskey']>(
    async (email) => {
      const result = await passkeysApi.login(email);
      // Same applySession as every other path, so the token store and user state can never diverge.
      return { user: await applySession(result.accessToken) };
    },
    [applySession],
  );

  const completeMfa = React.useCallback<AuthContextValue['completeMfa']>(
    async (mfaToken, code) => {
      const result = await authApi.verifyMfa({ mfaToken, code });
      return applySession(result.accessToken);
    },
    [applySession],
  );

  const logout = React.useCallback(async () => {
    try {
      await authApi.logout();
    } finally {
      setAccessToken(null);
      setUser(null);
      setStatus('unauthenticated');
    }
  }, []);

  const logoutAll = React.useCallback(async () => {
    try {
      await authApi.logoutAll();
    } finally {
      setAccessToken(null);
      setUser(null);
      setStatus('unauthenticated');
    }
  }, []);

  const hasPermission = React.useCallback(
    (permission: string) => !!user?.permissions.includes(permission) || !!user?.permissions.includes('*:*'),
    [user],
  );

  const isAdmin = React.useCallback((candidate: CurrentUser | null) => !!candidate?.roles.some((r) => ADMIN_ROLES.includes(r)), []);
  const isAdminArea = React.useCallback(() => isAdmin(user), [isAdmin, user]);

  const value = React.useMemo<AuthContextValue>(
    () => ({ status, user, login, loginWithPasskey, completeMfa, applySession, logout, logoutAll, refreshCurrentUser, hasPermission, isAdmin, isAdminArea }),
    [status, user, login, loginWithPasskey, completeMfa, applySession, logout, logoutAll, refreshCurrentUser, hasPermission, isAdmin, isAdminArea],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuthContext(): AuthContextValue {
  const ctx = React.useContext(AuthContext);
  if (!ctx) throw new Error('useAuthContext must be used within AuthProvider');
  return ctx;
}

/** Alias so pages that already import ADMIN_ROLES from here can pull the hook from the same place. */
export { useAuthContext as useAuth };
