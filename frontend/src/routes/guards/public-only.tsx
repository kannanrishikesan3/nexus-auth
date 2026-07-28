import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '@/hooks/use-auth';
import { PageSpinner } from '@/components/spinner';

/**
 * Attached to /, /login, /register, /forgot-password. An already-authenticated user is never
 * shown these again — bounced straight to their dashboard (role-appropriate) instead.
 */
export function PublicOnly() {
  const { status, isAdminArea } = useAuth();

  if (status === 'loading') return <PageSpinner />;
  if (status === 'authenticated') return <Navigate to={isAdminArea() ? '/admin/dashboard' : '/dashboard'} replace />;
  return <Outlet />;
}
