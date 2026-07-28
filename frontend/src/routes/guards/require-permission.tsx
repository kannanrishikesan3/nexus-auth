import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '@/hooks/use-auth';

/** Wraps a specific admin sub-route: `<Route element={<RequirePermission permission="users:read" />}>`. */
export function RequirePermission({ permission }: { permission: string }) {
  const { hasPermission } = useAuth();
  if (!hasPermission(permission)) return <Navigate to="/admin/unauthorized" replace />;
  return <Outlet />;
}
