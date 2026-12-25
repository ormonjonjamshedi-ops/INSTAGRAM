// Blocking on the site: the requests, and what to forget after them.
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../../shared/api/client';
import { refreshAll } from '../../shared/api/query-client';
import { useList, type Card } from '../follow/api';

export const useBlocked = () => useList<Card>('blocked', '/me/blocked', 10);

/** Blocks a person or takes the block back. It changes almost every list. */
export function useBlock(personId: string, method: 'PUT' | 'DELETE') {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => api(`/users/${personId}/block`, { method }),
    onSuccess: () => refreshAll(client),
  });
}
