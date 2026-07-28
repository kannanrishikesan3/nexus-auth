import { useQuery } from '@tanstack/react-query';
import { Download, ReceiptText } from 'lucide-react';
import { PageHeader } from '@/components/page-header';
import { Card, CardContent } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { PageSpinner } from '@/components/spinner';
import { EmptyState } from '@/components/empty-state';
import { analyticsApi } from '@/api/analytics';

export function ReportsPage() {
  const { data, isLoading } = useQuery({ queryKey: ['admin', 'reports'], queryFn: () => analyticsApi.reports() });

  function downloadCsv() {
    if (!data?.data.length) return;
    const rows = ['day,count', ...data.data.map((r) => `${r.day},${r.count}`)];
    const blob = new Blob([rows.join('\n')], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'login-report.csv';
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div>
      <PageHeader
        title="Reports"
        description="Exportable daily login counts for the last 30 days."
        actions={<Button variant="outline" onClick={downloadCsv} disabled={!data?.data.length}><Download className="h-4 w-4" /> Export CSV</Button>}
      />
      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <PageSpinner />
          ) : !data?.data.length ? (
            <div className="p-6">
              <EmptyState icon={ReceiptText} title="No data for this period" />
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Day</TableHead>
                  <TableHead>Logins</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.data.map((row) => (
                  <TableRow key={row.day}>
                    <TableCell>{row.day}</TableCell>
                    <TableCell className="tabular-nums">{row.count}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
