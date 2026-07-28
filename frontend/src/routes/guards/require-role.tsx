import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '@/hooks/use-auth';

/** Attached to /admin/**. A plain "user" hitting /admin/* bounces to their own dashboard, not to login. */
export function RequireRole() {
  const { isAdminArea } = useAuth();
  if (!isAdminArea()) return <Navigate to="/dashboard" replace />;
  return <Outlet />;
}
