// Posts: all requests to the server and the look of a post on the site.
import { useInfiniteQuery, useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { api, ApiError } from '../../shared/api/client';

export type PostFile = { id: string; kind: 'IMAGE' | 'VIDEO'; url: string; width: number; height: number };
/** The price is in hundredths: 12.50 is 1250. */
export type Product = { title: string; priceCents: number; currency: 'TJS' | 'RUB' | 'USD'; isSold: boolean };
export type PostView = {
  id: string;
  author: { id: string; username: string; fullName: string; avatarUrl: string | null };
  caption: string;
  hashtags: string[];
  media: PostFile[];
  createdAt: string;
  editedAt: string | null;
  counts: { likes: number; comments: number; reposts: number };
  viewer: { liked: boolean; saved: boolean; reposted: boolean; canRepost: boolean; isOwner: boolean };
  product?: Product; // only when it is a thing for sale
  ad?: { endsAt: string }; // only in my own post, while it is an ad
};

export const postPath = (id: string) => `/p/${id}`;

/** 24.12.2026, 22:50. Only numbers: not every browser knows the Tajik names of the months. */
export const postDate = (date: string) => new Date(date).toLocaleString('ru-RU', {
  day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
});

export const isStatus = (error: Error | null, status: number) => error instanceof ApiError && error.status === status;

const askPost = async (id: string) => (await api<{ post: PostView }>(`/posts/${encodeURIComponent(id)}`)).post;

export function usePost(id: string) {
  return useQuery({
    queryKey: ['post', id],
    queryFn: () => askPost(id),
    retry: false, // the page has its own "again" button
  });
}

/** The post for the edit form. We ask once, when the form opens: a later answer must not disturb the person who writes. */
export function usePostToEdit(id: string) {
  return useQuery({
    queryKey: ['post', id, 'edit'],
    queryFn: () => askPost(id),
    retry: false,
    staleTime: Infinity, // do not ask again while the form is open
    gcTime: 0, // forget it when the form closes: the next time we need the newest post
  });
}

export type PostPart = { items: PostView[]; nextCursor: string | null };

/** The posts of a person. */
export const useUserPosts = (username: string) => usePostList(['user', username, 'posts'], `/users/${username}/posts`);

/** A long list of posts, ten at a time. */
export function usePostList(queryKey: string[], path: string) {
  return useInfiniteQuery({
    queryKey,
    queryFn: ({ pageParam }) => api<PostPart>(`${path}?limit=10${pageParam && `&cursor=${pageParam}`}`),
    initialPageParam: '',
    getNextPageParam: (page) => page.nextCursor,
    retry: false,
  });
}

export type PostDraft = { caption: string; mediaIds: string[] };

/** `onCreated` opens the page of the new post. */
export function useCreatePost(onCreated: (post: PostView) => void) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (body: PostDraft) => (await api<{ post: PostView }>('/posts', { method: 'POST', body })).post,
    onSuccess: (post) => {
      showPost(client, post);
      onCreated(post);
    },
  });
}

/** `onSaved` goes back to the page of the post. Saving the same thing twice is safe. */
export function useSavePost(id: string, onSaved: () => void) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (body: PostDraft) => (await api<{ post: PostView }>(`/posts/${id}`, { method: 'PATCH', body })).post,
    onSuccess: (post) => {
      showPost(client, post);
      onSaved();
    },
  });
}

/** The answer of the server is the newest look of the post. Lists that contain it are asked again. */
export function showPost(client: QueryClient, post: PostView) {
  client.setQueryData(['post', post.id], post);
  void client.invalidateQueries({ queryKey: ['user'] });
  void client.invalidateQueries({ queryKey: ['feed'] });
  void client.invalidateQueries({ queryKey: ['reels'], refetchType: 'none' }); // at the next visit
}

/** `onDeleted` opens another page: this post does not exist any more. */
export function useDeletePost(id: string, onDeleted: () => void) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      try {
        await api(`/posts/${id}`, { method: 'DELETE' });
      } catch (error) {
        // The first answer could be lost on its way. Then the second try finds no post, and that is what we want.
        if (!(error instanceof Error && isStatus(error, 404))) throw error;
      }
    },
    onSuccess: () => {
      onDeleted();
      client.removeQueries({ queryKey: ['post', id] });
      void client.invalidateQueries({ queryKey: ['user'] }); // the profile has one post less
      void client.invalidateQueries({ queryKey: ['feed'] });
      void client.invalidateQueries({ queryKey: ['reels'], refetchType: 'none' });
    },
  });
}
