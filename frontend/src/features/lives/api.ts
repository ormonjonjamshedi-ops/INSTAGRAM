// Запросы прямого эфира. Видео сюда не попадает: оно идёт через LiveKit (room.ts).
import { useQuery } from '@tanstack/react-query';
import { api, ApiError } from '../../shared/api/client';

export type Author = { id: string; username: string; fullName: string; avatarUrl: string | null };
export type Live = { id: string; author: Author; isMine: boolean };
/** С этим браузер входит в комнату LiveKit. Токен живёт минуту и нужен только для входа. */
export type Entrance = { url: string; token: string };
/** Что приходит всем в эфире от нашего сервера. */
export type LiveMessage = { kind: 'comment'; id: string; author: Author; text: string } | { kind: 'heart'; id: string };

const EVERY = 10_000;

export const livePath = (id: string) => `/live/${id}`;
const addressOf = (id: string) => `/lives/${encodeURIComponent(id)}`;
export const isMissing = (error: unknown) => error instanceof ApiError && error.status === 404;

export const startLive = () => api<Entrance & { live: Live }>('/lives', { method: 'POST' });
export const enterLive = (id: string) => api<Entrance>(`${addressOf(id)}/viewers`, { method: 'POST' });
export const sendComment = (id: string, text: string) => api(`${addressOf(id)}/comments`, { method: 'POST', body: { text } });
export const sendHeart = (id: string) => api(`${addressOf(id)}/hearts`, { method: 'POST' });
export const askLive = (id: string) => api<{ live: Live }>(addressOf(id)).then(({ live }) => live);

/** Законченный эфир отвечает 404. Для владельца это тоже успех. */
export async function endLive(id: string): Promise<void> {
  try {
    await api(addressOf(id), { method: 'DELETE' });
  } catch (error) {
    if (!isMissing(error)) throw error;
  }
}

export const useLive = (id: string) =>
  useQuery({
    queryKey: ['live', id],
    queryFn: () => askLive(id),
    retry: (count, error) => count < 2 && !isMissing(error), // эфира нет: спрашивать снова незачем
  });

/** Эфиры моих подписок и можно ли вообще вести эфир. Спрашиваем раз в 10 секунд, пока таб виден (018-AC6). */
export const useLives = () =>
  useQuery({
    queryKey: ['lives'],
    queryFn: () => api<{ enabled: boolean; items: Live[] }>('/lives'),
    refetchInterval: (query) => (query.state.data?.enabled === false ? false : EVERY), // без ключей эфиров не бывает
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: 'always', // вернулись в таб: сразу свежий ответ
    retry: false, // через 10 секунд всё равно спросим снова
  });
