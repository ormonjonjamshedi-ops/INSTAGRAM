// Репосты: значок и число меняются сразу, а запросы идут по одному, как у like.
import { useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { api } from '../../shared/api/client';
import { changeInFeed } from '../feed/api';
import { usePostList, type PostView } from '../post/api';

/** Посты, чей репост сейчас отправляется. wanted: что человек нажал последним. saved: что уже знает сервер. */
const sending = new Map<string, { wanted: boolean; saved: boolean }>();

/** Делает репост, а если он уже есть, отменяет его. */
export function useRepost({ id, viewer: { reposted } }: PostView) {
  const client = useQueryClient();
  const { mutate, isError } = useMutation({
    mutationFn: async () => {
      const state = sending.get(id)!;
      while (state.saved !== state.wanted) {
        const next = state.wanted; // пока ждём ответа, человек может нажать ещё раз
        await api(`/posts/${id}/repost`, { method: next ? 'PUT' : 'DELETE' });
        state.saved = next;
      }
    },
    onError: () => showRepost(client, id, sending.get(id)!.saved), // возвращаем то, что знает сервер
    onSettled: () => {
      sending.delete(id);
      // Все места, где виден этот пост, снова спрашивают сервер. ['user'] включает и вкладку «Репостҳо».
      for (const queryKey of [['post', id], ['feed'], ['saved'], ['user']]) void client.invalidateQueries({ queryKey });
    },
  });
  return {
    isError,
    press: () => {
      const state = sending.get(id);
      const wanted = !(state ? state.wanted : reposted);
      // Старый ответ, который ещё в пути, не должен вернуть старое число.
      for (const queryKey of [['post', id], ['feed']]) void client.cancelQueries({ queryKey });
      showRepost(client, id, wanted);
      if (state) {
        state.wanted = wanted; // запрос уже идёт, он сам отправит следующий
        return;
      }
      sending.set(id, { wanted, saved: reposted });
      mutate();
    },
  };
}

function showRepost(client: QueryClient, id: string, reposted: boolean) {
  const change = (post: PostView): PostView => (post.viewer.reposted === reposted ? post : {
    ...post,
    counts: { ...post.counts, reposts: post.counts.reposts + (reposted ? 1 : -1) },
    viewer: { ...post.viewer, reposted },
  });
  client.setQueryData<PostView>(['post', id], (post) => post && change(post));
  changeInFeed(client, id, change);
}

export const useReposts = (username: string) => usePostList(['user', username, 'reposts'], `/users/${username}/reposts`);
