// Like посту: сердце меняется сразу, а запросы идут по одному, пока сервер не догонит последнее нажатие.
import { useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { api } from '../../shared/api/client';
import { changeInFeed } from '../feed/api';
import type { PostView } from '../post/api';

/** Посты, чей like сейчас отправляется. wanted: что человек нажал последним. saved: что уже знает сервер. */
const sending = new Map<string, { wanted: boolean; saved: boolean }>();

export type Like = ReturnType<typeof useLike>;

/** Ставит like, а если он уже стоит, забирает его. */
export function useLike({ id, viewer: { liked } }: PostView) {
  const client = useQueryClient();
  const { mutate, error } = useMutation({
    mutationFn: async () => {
      const state = sending.get(id)!;
      while (state.saved !== state.wanted) {
        const next = state.wanted; // пока ждём ответа, человек может нажать ещё раз
        await api(`/posts/${id}/like`, { method: next ? 'PUT' : 'DELETE' });
        state.saved = next;
      }
    },
    onError: () => showLike(client, id, sending.get(id)!.saved), // возвращаем то, что знает сервер
    onSettled: () => {
      sending.delete(id);
      // Все места, где виден этот пост, снова спрашивают сервер.
      for (const queryKey of [['post', id], ['feed'], ['saved'], ['user']]) void client.invalidateQueries({ queryKey });
    },
  });
  return {
    error,
    press: () => {
      const state = sending.get(id);
      const wanted = !(state ? state.wanted : liked);
      // Старый ответ, который ещё в пути, не должен вернуть старое сердце.
      for (const queryKey of [['post', id], ['feed']]) void client.cancelQueries({ queryKey });
      showLike(client, id, wanted);
      if (state) {
        state.wanted = wanted; // запрос уже идёт, он сам отправит следующий
        return;
      }
      sending.set(id, { wanted, saved: liked });
      mutate();
    },
  };
}

function showLike(client: QueryClient, id: string, liked: boolean) {
  const change = (post: PostView): PostView => (post.viewer.liked === liked ? post : {
    ...post,
    counts: { ...post.counts, likes: post.counts.likes + (liked ? 1 : -1) },
    viewer: { ...post.viewer, liked },
  });
  client.setQueryData<PostView>(['post', id], (post) => post && change(post));
  changeInFeed(client, id, change);
}
