// Stories: all requests to the server and the look of a story on the site.
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, ApiError } from '../../shared/api/client';
import { useList, type Card } from '../follow/api';
import type { PostFile } from '../post/api';

export type Story = {
  id: string;
  media: PostFile;
  createdAt: string;
  isSeen: boolean;
  isLiked: boolean; // by me
  viewCount: number | null; // only in my own stories
};
/** A story inside a message. */
export type LoneStory = Story & { author: Card };
export type StoryGroup = { author: Card; isMe: boolean; hasUnseen: boolean; stories: Story[] };

/** The row above the feed: I and the people I follow. */
export function useStoryRow() {
  return useQuery({
    queryKey: ['stories', 'row'],
    queryFn: async () => (await api<{ items: StoryGroup[] }>('/stories')).items,
    retry: false, // the row has its own "again" button
  });
}

/** The active stories of one person. null: there is nothing for me. */
export function useStoriesOf(username: string, isEnabled: boolean) {
  return useQuery({
    queryKey: ['stories', 'user', username],
    queryFn: async () => (await api<{ group: StoryGroup | null }>(`/users/${username}/stories`)).group,
    enabled: isEnabled,
    retry: false,
  });
}

type Page = { items: Story[]; nextCursor: string | null };

/** My stories older than 24 hours, ten at a time. */
export function useArchive() {
  return useInfiniteQuery({
    queryKey: ['stories', 'archive'],
    queryFn: ({ pageParam }) => api<Page>(`/me/stories/archive?limit=10${pageParam && `&cursor=${pageParam}`}`),
    initialPageParam: '',
    getNextPageParam: (page) => page.nextCursor,
    retry: false,
  });
}

export const useViewers = (storyId: string) => useList<Card & { hasLiked: boolean }>('story-viewers', `/stories/${storyId}/viewers`, 10);

/** Tells the server that I have seen the story. If it fails, the story simply stays "new". */
export const sendSeen = (storyId: string) => api(`/stories/${storyId}/view`, { method: 'PUT' }).catch(() => {});

/** The heart changes at once. After an error it goes back. */
export function useLikeStory(storyId: string, onLike: (isLiked: boolean) => void) {
  const { mutate, isError } = useMutation({
    scope: { id: `story-like-${storyId}` }, // quick presses go one after another, the last one wins
    mutationFn: (isLiked: boolean) => api(`/stories/${storyId}/like`, { method: isLiked ? 'PUT' : 'DELETE' }),
    onMutate: (isLiked) => onLike(isLiked),
    onError: (_error, isLiked) => onLike(!isLiked),
  });
  return { press: mutate, isError };
}

export function usePublishStory(onPublished: () => void) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (mediaId: string) => api('/stories', { method: 'POST', body: { mediaId } }),
    onSuccess: onPublished,
    // Also after an error: the story could be made although its answer was lost.
    onSettled: () => void client.invalidateQueries({ queryKey: ['stories'] }),
  });
}

/** After the viewer closes, the rings and the archive are asked again (see StoryViewer). */
export function useDeleteStory(onDeleted: (storyId: string) => void) {
  return useMutation({
    mutationFn: async (storyId: string) => {
      try {
        await api(`/stories/${storyId}`, { method: 'DELETE' });
      } catch (error) {
        // The first answer could be lost on its way. Then the second try finds no story, and that is what we want.
        if (!(error instanceof ApiError && error.status === 404)) throw error;
      }
    },
    onSuccess: (_answer, storyId) => onDeleted(storyId),
  });
}
