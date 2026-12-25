// Notifications on the site: the list, the number in the menu and "I have seen them".
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { api } from '../../shared/api/client';
import type { Card } from '../follow/api';

export type Notification = {
  key: string;
  type: 'POST_LIKE' | 'COMMENT_LIKE' | 'COMMENT' | 'REPLY' | 'FOLLOW' | 'FOLLOW_REQUEST';
  actor: Card;
  createdAt: string;
  post: { id: string; cover: { kind: 'IMAGE' | 'VIDEO'; url: string } | null } | null;
  text: string | null;
};
type Part = { items: Notification[]; nextCursor: string | null; seenAt: string | null };

const countKey = ['notifications', 'count'];

/** The number in the menu. We ask again every minute: these things happen without us. */
export function useNewCount(): number {
  const { data } = useQuery({
    queryKey: countKey,
    queryFn: async () => (await api<{ total: number }>('/me/notifications/count')).total,
    refetchInterval: 60_000,
    retry: false,
  });
  return data ?? 0;
}

/** The list of the page. As soon as it is shown, everything in it counts as seen. */
export function useNotifications() {
  const query = useInfiniteQuery({
    queryKey: ['notifications', 'list'],
    queryFn: ({ pageParam }) => api<Part>(`/me/notifications?limit=10${pageParam && `&cursor=${pageParam}`}`),
    initialPageParam: '',
    getNextPageParam: (part) => part.nextCursor,
    retry: false, // the page has its own button "Try again"
    gcTime: 0, // every visit starts with a fresh list
  });
  const parts = query.data?.pages;

  // Until I leave the page, new is what I had not seen when I came. undefined = the list is not here yet.
  const [seenBefore, setSeenBefore] = useState<string | null>();
  if (parts && seenBefore === undefined) setSeenBefore(parts[0]!.seenAt);

  const newest = parts?.[0]!.items[0]?.createdAt;
  const { mutate: markSeen } = useMarkSeen();
  useEffect(() => {
    if (newest) markSeen(newest);
  }, [newest, markSeen]);

  return {
    query,
    items: parts && withoutRepeats(parts.flatMap((part) => part.items)),
    isNew: (item: Notification) => !seenBefore || item.createdAt > seenBefore,
  };
}

/** We send the date of the newest one on the page, not the time now: what came a moment ago stays new. */
function useMarkSeen() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (until: string) => api('/me/notifications/seen', { method: 'PUT', body: { until } }),
    onSuccess: () => client.invalidateQueries({ queryKey: countKey }),
  });
}

/** A like that was taken back and given again moves to the top and can come in two parts. */
const withoutRepeats = (items: Notification[]) => [...new Map([...items].reverse().map((item) => [item.key, item])).values()].reverse();
