import { PageHeader } from '@/components/page-header';
import { AuditLogTable } from '@/components/audit-log-table';
import { securityLogsApi } from '@/api/logs';

export function SecurityLogsPage() {
  return (
    <div>
      <PageHeader title="Security Logs" description="Account lockouts, MFA changes, refresh-token reuse detection, and other security events." />
      <AuditLogTable queryKey="admin-security-logs" fetcher={securityLogsApi.list} />
    </div>
  );
}
