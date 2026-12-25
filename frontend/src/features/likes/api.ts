// Like посту: запросы к серверу.
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../../shared/api/client';
import { changeInFeed } from '../feed/api';
import type { PostView } from '../post/api';

/** Ставит like, а если он уже стоит, забирает его. */
export function useLike({ id, viewer: { liked } }: PostView) {
  const client = useQueryClient();
  const mutationKey = ['like', id];
  const { mutate, error } = useMutation({
    mutationKey,
    mutationFn: () => api(`/posts/${id}/like`, { method: liked ? 'DELETE' : 'PUT' }),
    onSuccess: () => {
      const change = (post: PostView): PostView => ({
        ...post,
        counts: { ...post.counts, likes: post.counts.likes + (liked ? -1 : 1) },
        viewer: { ...post.viewer, liked: !liked },
      });
      client.setQueryData<PostView>(['post', id], (post) => post && change(post));
      changeInFeed(client, id, change);
      // Все места, где виден этот пост, снова спрашивают сервер.
      for (const queryKey of [['post', id], ['feed'], ['saved'], ['user']]) void client.invalidateQueries({ queryKey });
    },
  });
  return {
    error,
    press: () => {
      if (client.isMutating({ mutationKey }) === 0) mutate(); // на первое нажатие ещё нет ответа
    },
  };
}
