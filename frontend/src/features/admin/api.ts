// The requests of the admin. The server checks the right every time.
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../../shared/api/client';
import { refreshAll } from '../../shared/api/query-client';
import type { PhotoView } from '../comments/api';
import { useList, type Card } from '../follow/api';
import type { PostView } from '../post/api';
import type { ReportKind, ReportReason } from '../reports/report-dialog';

export type ReportView = {
  id: string;
  kind: ReportKind;
  reason: ReportReason;
  status: 'NEW' | 'RESOLVED' | 'REJECTED';
  createdAt: string;
  accused: Card & { isBanned: boolean; isAdmin: boolean };
  post: PostView | null; // null: another kind of report, or it is deleted already
  comment: { id: string; text: string; photo: PhotoView | null } | null;
};
export type Box = 'new' | 'closed';
export type Decision = 'delete' | 'reject' | 'ban';

export const useReports = (box: Box) => useList<ReportView>('reports', `/admin/reports?box=${box}`, 10);
export const useBanned = () => useList<Card>('banned', '/admin/banned', 10);

export function useDecide() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, decision }: { id: string; decision: Decision }) => api(`/admin/reports/${id}/${decision}`, { method: 'POST' }),
    onSuccess: () => refreshAll(client), // a deleted post leaves the feed too
  });
}

export function useUnban(personId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => api(`/admin/banned/${personId}`, { method: 'DELETE' }),
    onSuccess: () => refreshAll(client),
  });
}
