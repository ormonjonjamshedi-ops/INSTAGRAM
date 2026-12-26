// Лента: запрос к серверу и изменение поста, который в ней уже виден.
import { useInfiniteQuery, type InfiniteData, type QueryClient } from '@tanstack/react-query';
import { api } from '../../shared/api/client';
import type { PostPart, PostView } from '../post/api';

export type FeedItem = {
  key: string;
  section: 'following' | 'suggested'; // мой круг или рекомендации
  repostedBy: PostView['author'] | null;
  post: PostView;
};
type FeedPart = { items: FeedItem[]; nextCursor: string | null };

export function useFeed() {
  return useInfiniteQuery({
    queryKey: ['feed'],
    queryFn: ({ pageParam }) => api<FeedPart>(`/feed?limit=10${pageParam && `&cursor=${pageParam}`}`),
    initialPageParam: '',
    getNextPageParam: (part) => part.nextCursor,
    retry: false, // у ленты своя кнопка «Аз нав»
  });
}

/** Меняет один пост в ленте сразу, не дожидаясь нового ответа сервера. */
export function changeInFeed(client: QueryClient, postId: string, change: (post: PostView) => PostView) {
  for (const list of ['products', 'ads']) {
    client.setQueryData<InfiniteData<PostPart>>(['feed', list], (data) => data && {
      ...data,
      pages: data.pages.map((part) => ({ ...part, items: part.items.map((post) => (post.id === postId ? change(post) : post)) })),
    });
  }
  client.setQueryData<InfiniteData<FeedPart>>(['feed'], (data) => data && {
    ...data,
    pages: data.pages.map((part) => ({
      ...part,
      items: part.items.map((item) => (item.post.id === postId ? { ...item, post: change(item.post) } : item)),
    })),
  });
}
