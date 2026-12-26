// The shop: requests to the server. A product is a post, so opening, deleting and likes are in post/api.
import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../../shared/api/client';
import { showPost, usePostList, type PostPart, type PostView, type Product } from '../post/api';

export type ProductDraft = Pick<Product, 'title' | 'priceCents' | 'currency'> & { caption: string; mediaIds: string[] };

/** The goods of a person, the sold ones too. */
export const useUserProducts = (username: string) => usePostList(['user', username, 'products'], `/users/${username}/products`);

/** The goods for the feed. The key begins with "feed": when the feed is asked again, the goods are too. */
export function useSuggestedProducts(isNeeded: boolean) {
  return useInfiniteQuery({
    queryKey: ['feed', 'products'],
    queryFn: ({ pageParam }) => api<PostPart>(`/products/suggested?limit=10${pageParam && `&cursor=${pageParam}`}`),
    initialPageParam: '',
    getNextPageParam: (part) => part.nextCursor,
    enabled: isNeeded,
    retry: false, // without goods the feed works as before
  });
}

export function useSetSeller() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (isSeller: boolean) => api<{ isSeller: boolean }>('/me/seller', { method: 'PUT', body: { isSeller } }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['user'] }),
  });
}

/** Without `id` it makes a new product. `onSaved` opens its page. */
export function useSaveProduct(id: string | null, onSaved: (post: PostView) => void) {
  return useChange((body: ProductDraft) => (id ? api(`/products/${id}`, { method: 'PATCH', body }) : api('/products', { method: 'POST', body })), onSaved);
}

export const useSetSold = (id: string) =>
  useChange((isSold: boolean) => api(`/products/${id}/sold`, { method: 'PUT', body: { isSold } }));

/** The server answers with the newest look of the product. */
function useChange<T>(send: (body: T) => Promise<{ post: PostView }>, onSaved?: (post: PostView) => void) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: send,
    onSuccess: ({ post }) => {
      showPost(client, post);
      onSaved?.(post);
    },
  });
}
