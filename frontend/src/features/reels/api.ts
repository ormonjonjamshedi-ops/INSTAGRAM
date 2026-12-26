// Reels: all requests to the server and the memory of its answers.
import { useInfiniteQuery, useQuery, type InfiniteData, type QueryClient } from '@tanstack/react-query';
import { api } from '../../shared/api/client';
import type { Card, FollowState } from '../follow/api';
import { usePostList, type PostView } from '../post/api';

export type ReelView = {
  post: PostView;
  followState: FollowState; // me and the author
  likedBy: Card[]; // people I follow, up to three
  isAd?: true; // it stands here as an ad: the site writes this itself
};
export type ReelTab = 'all' | 'friends';
type Part = { items: ReelView[]; nextCursor: string | null };

export const reelPath = (id: string) => `/reels/${id}`;

/** The list is not asked again while the person watches: a reel must not run away from under the finger. */
export function useReels(tab: ReelTab) {
  return useInfiniteQuery({
    queryKey: ['reels', 'list', tab],
    queryFn: ({ pageParam }) => api<Part>(`/reels?tab=${tab}&limit=10${pageParam && `&cursor=${pageParam}`}`),
    initialPageParam: '',
    getNextPageParam: (part) => part.nextCursor,
    retry: false, // the page has its own "again" button
    staleTime: Infinity,
  });
}

/** The reel of the address /reels/<id>. Without an id nothing is asked. */
export function useReel(id: string | undefined) {
  return useQuery({
    queryKey: ['reels', 'one', id],
    queryFn: async () => (await api<{ reel: ReelView }>(`/reels/${encodeURIComponent(id!)}`)).reel,
    enabled: id !== undefined,
    retry: false,
    staleTime: Infinity,
  });
}

/**
 * The newest look of a post in the list. Like, save, repost and comments all change ['post', id],
 * so a reel that reads it here shows the change at once.
 */
export function useFreshPost(post: PostView, loadedAt: number): PostView {
  const { data } = useQuery({
    queryKey: ['post', post.id],
    queryFn: async () => (await api<{ post: PostView }>(`/posts/${encodeURIComponent(post.id)}`)).post,
    initialData: post,
    initialDataUpdatedAt: loadedAt,
    staleTime: 60_000,
    retry: false,
  });
  return data;
}

/** I have followed the author: his other reels must know it too. */
export function showFollowInReels(client: QueryClient, authorId: string, followState: FollowState) {
  const change = (reel: ReelView) => (reel.post.author.id === authorId ? { ...reel, followState } : reel);
  for (const list of ['list', 'ads']) {
    client.setQueriesData<InfiniteData<Part>>({ queryKey: ['reels', list] }, (data) => data && {
      ...data,
      pages: data.pages.map((part) => ({ ...part, items: part.items.map(change) })),
    });
  }
  client.setQueriesData<ReelView>({ queryKey: ['reels', 'one'] }, (reel) => reel && change(reel));
}

export const useUserReels = (username: string) => usePostList(['user', username, 'reels'], `/users/${username}/reels`);
/** Under ['user'], because a like asks everything under it again. */
export const useLikedReels = () => usePostList(['user', 'liked-reels'], '/me/liked-reels');
