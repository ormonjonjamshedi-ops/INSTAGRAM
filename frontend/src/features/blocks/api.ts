// Blocking on the site: the requests, and what to forget after them.
import { useMutation, useQueryClient, type Query } from '@tanstack/react-query';
import { api } from '../../shared/api/client';
import { useList, type Card } from '../follow/api';

export const useBlocked = () => useList<Card>('blocked', '/me/blocked', 10);

/** Blocks a person or takes the block back. */
export function useBlock(personId: string, method: 'PUT' | 'DELETE') {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => api(`/users/${personId}/block`, { method }),
    onSuccess: async () => {
      // A block changes almost every list. Only my own account stays as it was.
      const isOld = (query: Query) => query.queryKey[0] !== 'me';
      client.removeQueries({ predicate: isOld, type: 'inactive' });
      await client.invalidateQueries({ predicate: isOld });
    },
  });
}
