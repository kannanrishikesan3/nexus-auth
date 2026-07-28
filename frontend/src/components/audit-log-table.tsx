import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ScrollText, ChevronLeft, ChevronRight, Search } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { EmptyState } from '@/components/empty-state';
import { PageSpinner } from '@/components/spinner';
import type { AuditLogRow, Paginated } from '@/api/types';

export function AuditLogTable({ queryKey, fetcher }: { queryKey: string; fetcher: (params: { page: number; pageSize: number; action?: string }) => Promise<Paginated<AuditLogRow>> }) {
  const [page, setPage] = useState(1);
  const [action, setAction] = useState('');
  const { data, isLoading } = useQuery({
    queryKey: [queryKey, page, action],
    queryFn: () => fetcher({ page, pageSize: 25, action: action || undefined }),
  });

  return (
    <div>
      <div className="mb-4 max-w-xs">
        <div className="relative">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input placeholder="Filter by action…" className="pl-8" value={action} onChange={(e) => { setAction(e.target.value); setPage(1); }} />
        </div>
      </div>
      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <PageSpinner />
          ) : !data?.data.length ? (
            <div className="p-6">
              <EmptyState icon={ScrollText} title="No events found" />
            </div>
          ) : (
            <>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Action</TableHead>
                    <TableHead>Actor</TableHead>
                    <TableHead>Target</TableHead>
                    <TableHead>IP address</TableHead>
                    <TableHead>When</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.data.map((row) => (
                    <TableRow key={row.id}>
                      <TableCell className="font-mono text-xs">{row.action}</TableCell>
                      <TableCell>{row.actorId ?? <span className="text-muted-foreground">system</span>}</TableCell>
                      <TableCell>{row.targetType ? `${row.targetType} #${row.targetId}` : '—'}</TableCell>
                      <TableCell className="font-mono text-xs">{row.ipAddress ?? '—'}</TableCell>
                      <TableCell>{new Date(row.createdAt).toLocaleString()}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <div className="flex items-center justify-between border-t border-border p-3 text-sm text-muted-foreground">
                <span>Page {data.meta.page} of {Math.max(1, Math.ceil(data.meta.total / data.meta.pageSize))} · {data.meta.total} events</span>
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}><ChevronLeft className="h-4 w-4" /></Button>
                  <Button variant="outline" size="sm" disabled={page * data.meta.pageSize >= data.meta.total} onClick={() => setPage((p) => p + 1)}><ChevronRight className="h-4 w-4" /></Button>
                </div>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
