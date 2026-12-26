// Ads: requests to the server and the places where the ads stand.
import { useInfiniteQuery, useMutation, useQueryClient, type InfiniteData, type UseInfiniteQueryResult } from '@tanstack/react-query';
import { useEffect } from 'react';
import { api, ApiError } from '../../shared/api/client';
import { showPost, type PostPart, type PostView } from '../post/api';
import type { ReelView } from '../reels/api';

const FIRST_AD = 3; // the ad stands after the post number 3
const POSTS_BETWEEN = 5; // and then after 8, 13, 18…

/** Which ad stands after the post with this number? 0 is the first ad, -1 means no ad here. */
export const adAfter = (place: number) =>
  (place >= FIRST_AD && (place - FIRST_AD) % POSTS_BETWEEN === 0 ? (place - FIRST_AD) / POSTS_BETWEEN : -1);

/** How many ads a list of this length needs. */
export const adsFor = (length: number) => Math.max(0, Math.floor((length - FIRST_AD) / POSTS_BETWEEN) + 1);

type Part<T> = { items: T[]; nextCursor: string | null };

/** The key begins with "feed": when the feed is asked again, the ads are too. */
export function useFeedAds(isNeeded: boolean) {
  return useInfiniteQuery({
    queryKey: ['feed', 'ads'],
    queryFn: ({ pageParam }) => api<PostPart>(`/ads?place=feed&limit=10${pageParam && `&cursor=${pageParam}`}`),
    initialPageParam: '',
    getNextPageParam: (part) => part.nextCursor,
    enabled: isNeeded,
    retry: false, // without ads the feed works as before
  });
}

/** Like the list of reels, they are not asked again while the person watches. */
export function useReelAds(isNeeded: boolean) {
  return useInfiniteQuery({
    queryKey: ['reels', 'ads'],
    queryFn: ({ pageParam }) => api<Part<ReelView>>(`/ads?place=reels&limit=10${pageParam && `&cursor=${pageParam}`}`),
    initialPageParam: '',
    getNextPageParam: (part) => part.nextCursor,
    enabled: isNeeded,
    retry: false,
    staleTime: Infinity,
  });
}

/** Asks for the next parts until there are `needed` things, or no more of them. Each thing is there once. */
export function useEnough<T>(query: UseInfiniteQueryResult<InfiniteData<Part<T>>>, needed: number, idOf: (item: T) => string): T[] {
  const { data, error, isFetching, hasNextPage, fetchNextPage } = query;
  const items = [...new Map((data?.pages.flatMap((part) => part.items) ?? []).map((item) => [idOf(item), item])).values()];
  const isShort = items.length < needed && hasNextPage && !isFetching && !error;
  useEffect(() => {
    if (isShort) void fetchNextPage();
  }, [isShort, fetchNextPage]);
  return items;
}

/** Starts the ad for so many days. null stops it. */
export function useSetAd(postId: string, onDone: () => void) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (days: number | null) => api<{ post: PostView }>(`/ads/${postId}`, days ? { method: 'PUT', body: { days } } : { method: 'DELETE' }),
    onSuccess: ({ post }) => {
      showPost(client, post);
      onDone();
    },
  });
}

/** The key of the text that explains why the ad has not started. */
export function reasonOf(error: Error) {
  const code = error instanceof ApiError ? error.code : '';
  if (code === 'PRIVATE_ACCOUNT') return 'errors.isPrivate';
  return code === 'ALREADY_AD' ? 'errors.already' : 'errors.failed';
}
