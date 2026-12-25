// Notifications on the site: the list, the number in the menu and "I have seen them".
import {
  useInfiniteQuery, useMutation, useQuery, useQueryClient, type InfiniteData, type QueryClient,
} from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { api } from '../../shared/api/client';
import type { Card, FollowState } from '../follow/api';

export type Notification = {
  key: string;
  type: 'POST_LIKE' | 'COMMENT_LIKE' | 'COMMENT' | 'REPLY' | 'FOLLOW' | 'FOLLOW_REQUEST';
  actor: Card;
  createdAt: string;
  post: { id: string; cover: { kind: 'IMAGE' | 'VIDEO'; url: string } | null } | null;
  text: string | null;
  followState: FollowState | null; // only for a new follower: do I follow him back?
};
type Part = { items: Notification[]; nextCursor: string | null; seenAt: string | null };

const countKey = ['notifications', 'count'];
const listKey = ['notifications', 'list'];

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
    queryKey: listKey,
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

/** I pressed "follow" somewhere: the button in the list changes too. */
export function showFollowInNotifications(client: QueryClient, personId: string, followState: FollowState): void {
  client.setQueryData<InfiniteData<Part>>(listKey, (data) => data && {
    ...data,
    pages: data.pages.map((part) => ({
      ...part,
      items: part.items.map((item) => (item.type === 'FOLLOW' && item.actor.id === personId ? { ...item, followState } : item)),
    })),
  });
}

export const groups = ['today', 'yesterday', 'week', 'earlier'] as const;
export type Group = (typeof groups)[number];

/** Today and yesterday are days of the calendar by the clock of the browser, "this week" is the last seven days. */
export function groupOf(date: string, now = new Date()): Group {
  const time = Date.parse(date);
  const [year, month, day] = [now.getFullYear(), now.getMonth(), now.getDate()];
  if (time >= new Date(year, month, day).getTime()) return 'today';
  if (time >= new Date(year, month, day - 1).getTime()) return 'yesterday';
  return time > now.getTime() - 7 * 24 * 60 * 60 * 1000 ? 'week' : 'earlier';
}
