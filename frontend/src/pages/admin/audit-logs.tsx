import { PageHeader } from '@/components/page-header';
import { AuditLogTable } from '@/components/audit-log-table';
import { auditLogsApi } from '@/api/logs';

export function AdminAuditLogsPage() {
  return (
    <div>
      <PageHeader title="Audit Logs" description="Every privileged action, with who did it, to what, and from where." />
      <AuditLogTable queryKey="admin-audit-logs" fetcher={auditLogsApi.list} />
    </div>
  );
}
