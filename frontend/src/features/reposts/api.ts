// Репосты: запросы к серверу.
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../../shared/api/client';
import { changeInFeed } from '../feed/api';
import { usePostList, type PostView } from '../post/api';

/** Делает репост, а если он уже есть, отменяет его. */
export function useRepost({ id, viewer: { reposted } }: PostView) {
  const client = useQueryClient();
  const mutationKey = ['repost', id];
  const { mutate, isError } = useMutation({
    mutationKey,
    mutationFn: () => api(`/posts/${id}/repost`, { method: reposted ? 'DELETE' : 'PUT' }),
    onSuccess: () => {
      const change = (post: PostView): PostView => ({ ...post, viewer: { ...post.viewer, reposted: !reposted } });
      client.setQueryData<PostView>(['post', id], (post) => post && change(post));
      changeInFeed(client, id, change);
      // Все места, где виден этот пост, снова спрашивают сервер. ['user'] включает и вкладку «Репостҳо».
      for (const queryKey of [['post', id], ['feed'], ['saved'], ['user']]) void client.invalidateQueries({ queryKey });
    },
  });
  return {
    isError,
    press: () => {
      if (client.isMutating({ mutationKey }) === 0) mutate(); // на первое нажатие ещё нет ответа
    },
  };
}

export const useReposts = (username: string) => usePostList(['user', username, 'reposts'], `/users/${username}/reposts`);
