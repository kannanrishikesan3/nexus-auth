import { Link } from 'react-router-dom';
import { ShieldOff } from 'lucide-react';
import { Button } from '@/components/ui/button';

export function UnauthorizedPage() {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4 px-4 text-center">
      <ShieldOff className="h-10 w-10 text-muted-foreground" />
      <h1 className="text-2xl font-semibold">You don't have access to this page</h1>
      <p className="max-w-sm text-sm text-muted-foreground">Ask an administrator to grant you the required permission.</p>
      <Button asChild>
        <Link to="/admin/dashboard">Back to dashboard</Link>
      </Button>
    </div>
  );
}
