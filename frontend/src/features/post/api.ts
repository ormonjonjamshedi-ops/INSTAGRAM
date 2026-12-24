// Posts: all requests to the server and the look of a post on the site.
import { useInfiniteQuery, useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { api, ApiError } from '../../shared/api/client';

export type PostFile = { id: string; kind: 'IMAGE' | 'VIDEO'; url: string; width: number; height: number };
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
};

export const postPath = (id: string) => `/p/${id}`;

/** 24.12.2026, 22:50. Only numbers: not every browser knows the Tajik names of the months. */
export const postDate = (date: string) => new Date(date).toLocaleString('ru-RU', {
  day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
});

export const isStatus = (error: Error | null, status: number) => error instanceof ApiError && error.status === status;

export function usePost(id: string) {
  return useQuery({
    queryKey: ['post', id],
    queryFn: async () => (await api<{ post: PostView }>(`/posts/${encodeURIComponent(id)}`)).post,
    retry: false, // the page has its own "again" button
  });
}

type Page = { items: PostView[]; nextCursor: string | null };

/** The posts of a person, ten at a time. */
export function useUserPosts(username: string) {
  return useInfiniteQuery({
    queryKey: ['user', username, 'posts'],
    queryFn: ({ pageParam }) => api<Page>(`/users/${username}/posts?limit=10${pageParam && `&cursor=${pageParam}`}`),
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

/** The answer of the server is the newest look of the post. Lists that contain it are asked again. */
function showPost(client: QueryClient, post: PostView) {
  client.setQueryData(['post', post.id], post);
  void client.invalidateQueries({ queryKey: ['user'] });
  void client.invalidateQueries({ queryKey: ['feed'] });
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
    },
  });
}
