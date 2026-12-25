// Search: all requests to the server and the addresses of its pages.
import { useQuery } from '@tanstack/react-query';
import { api } from '../../shared/api/client';
import { usePeople } from '../follow/api';
import { usePostList } from '../post/api';

type Tag = { name: string; posts: number };

export const tagPath = (name: string) => `/tags/${encodeURIComponent(name)}`;

export const useFoundPeople = (text: string) => usePeople(`/search/people?q=${encodeURIComponent(text)}`);

export function useFoundTags(text: string) {
  return useQuery({
    queryKey: ['tags', text],
    queryFn: async () => (await api<{ items: Tag[] }>(`/search/tags?q=${encodeURIComponent(text)}`)).items,
    retry: false, // the list has its own "again" button
  });
}

export const useTagPosts = (name: string) => usePostList(['tag', name], `/search/tags/${encodeURIComponent(name)}/posts`);

/** The most popular posts. The server gives them all at once. */
export const useExplore = () => usePostList(['explore'], '/search/explore');
