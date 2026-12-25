// Подписки на сайте: все запросы к серверу и память о его ответах.
import {
  useInfiniteQuery, useMutation, useQuery, useQueryClient, type InfiniteData, type QueryClient,
} from '@tanstack/react-query';
import { api } from '../../shared/api/client';
import { showFollowInNotifications } from '../notifications/api';
import type { Profile } from '../profile/use-profile';
import { showFollowInReels } from '../reels/api';

/** none = можно подписаться, requested = запрос ждёт ответа, following = я подписан. */
export type FollowState = 'none' | 'requested' | 'following';
export type Card = { id: string; username: string; fullName: string; avatarUrl: string | null };
export type Person = Card & { followState: FollowState };

type Page<T> = { items: T[]; nextCursor: string | null };
export type List<T> = {
  items: T[] | undefined; // undefined = ещё не загрузили
  error: Error | null;
  hasMore: boolean;
  isLoadingMore: boolean;
  loadMore: () => void;
  retry: () => void;
};

/** Список людей, который приходит частями: сначала 10, потом «показать ещё». */
export function useList<T>(key: string, path: string, limit: number): List<T> {
  const start = `${path}${path.includes('?') ? '&' : '?'}limit=${limit}`; // у поиска в адресе уже есть ?q=
  const query = useInfiniteQuery({
    queryKey: [key, path, limit],
    queryFn: ({ pageParam }) => api<Page<T>>(`${start}${pageParam && `&cursor=${pageParam}`}`),
    initialPageParam: '',
    getNextPageParam: (page) => page.nextCursor,
    retry: false, // на странице есть своя кнопка «Ещё раз»
  });
  return {
    items: query.data?.pages.flatMap((page) => page.items),
    error: query.isFetching ? null : query.error,
    hasMore: query.hasNextPage,
    isLoadingMore: query.isFetchingNextPage,
    loadMore: () => void query.fetchNextPage(),
    retry: () => void query.refetch(),
  };
}

export const usePeople = (path: string, limit = 10) => useList<Person>('people', path, limit);
export const useRequests = () => useList<Card>('follow-requests', '/me/follow-requests', 10);

/** Число запросов для страницы уведомлений. Раз в минуту спрашиваем снова: люди присылают их без нас. */
export function useRequestCount(): number {
  const { data } = useQuery({
    queryKey: ['follow-requests', 'count'],
    queryFn: async () => (await api<{ total: number }>('/me/follow-requests?limit=1')).total,
    refetchInterval: 60_000,
    retry: false,
  });
  return data ?? 0;
}

/** Нажатие на кнопку: подписаться, а если уже подписан или ждёт ответа, отменить. */
export function useFollow({ id, followState }: Pick<Person, 'id' | 'followState'>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (): Promise<FollowState> => {
      if (followState === 'none') {
        return (await api<{ followState: FollowState }>(`/users/${id}/follow`, { method: 'PUT' })).followState;
      }
      await api(`/users/${id}/follow`, { method: 'DELETE' });
      return 'none';
    },
    onSuccess: (newState) => showState(client, id, newState),
  });
}

/** Меняет кнопку этого человека везде, где он сейчас виден. */
function showState(client: QueryClient, id: string, followState: FollowState) {
  client.setQueriesData<InfiniteData<Page<Person>>>({ queryKey: ['people'] }, (data) => data && {
    ...data,
    pages: data.pages.map((page) => ({
      ...page,
      items: page.items.map((person) => (person.id === id ? { ...person, followState } : person)),
    })),
  });
  client.setQueriesData<Profile>({ queryKey: ['user'] }, (profile) =>
    profile?.id === id ? { ...profile, followState } : profile);
  showFollowInReels(client, id, followState);
  showFollowInNotifications(client, id, followState);
  // Числа и права в профиле и состав ленты тоже изменились: спрашиваем сервер.
  void client.invalidateQueries({ queryKey: ['user'] });
  void client.invalidateQueries({ queryKey: ['feed'] });
  void client.invalidateQueries({ queryKey: ['stories'] });
  void client.invalidateQueries({ queryKey: ['reels'], refetchType: 'none' }); // при следующем открытии
}

/** Ответ на запрос ко мне. После него список и число в меню обновляются. */
export function useAnswerRequest(personId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (answer: 'accept' | 'reject') => api(`/me/follow-requests/${personId}/${answer}`, { method: 'POST' }),
    // Обновляем и после ошибки: человек мог сам отменить свой запрос.
    onSettled: () => {
      void client.invalidateQueries({ queryKey: ['user'] });
      void client.invalidateQueries({ queryKey: ['notifications'] }); // число в меню и строка запроса
      return client.invalidateQueries({ queryKey: ['follow-requests'] });
    },
  });
}

export function useRemoveFollower(personId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => api(`/me/followers/${personId}`, { method: 'DELETE' }),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['user'] });
      return client.invalidateQueries({ queryKey: ['people'] });
    },
  });
}

type Privacy = { isPrivate: boolean };

export const usePrivacy = () =>
  useQuery({ queryKey: ['privacy'], queryFn: () => api<Privacy>('/me/privacy'), retry: false });

export function useSetPrivacy() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: Privacy) => api<Privacy>('/me/privacy', { method: 'PUT', body }),
    onSuccess: (answer) => {
      client.setQueryData(['privacy'], answer);
      void client.invalidateQueries({ queryKey: ['user'] });
    },
  });
}
