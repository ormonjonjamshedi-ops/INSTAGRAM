// Запросы прямого эфира. Видео сюда не попадает: оно идёт через LiveKit (use-room.ts).
import { useQuery } from '@tanstack/react-query';
import { api, ApiError } from '../../shared/api/client';

export type Live = {
  id: string;
  author: { id: string; username: string; fullName: string; avatarUrl: string | null };
  isMine: boolean;
};
/** С этим браузер входит в комнату LiveKit. Токен живёт минуту и нужен только для входа. */
export type Entrance = { url: string; token: string };

export const livePath = (id: string) => `/live/${id}`;

export const startLive = () => api<Entrance & { live: Live }>('/lives', { method: 'POST' });
export const enterLive = (id: string) => api<Entrance>(`/lives/${encodeURIComponent(id)}/viewers`, { method: 'POST' });

/** Законченный эфир отвечает 404. Для владельца это тоже успех. */
export async function endLive(id: string): Promise<void> {
  try {
    await api(`/lives/${encodeURIComponent(id)}`, { method: 'DELETE' });
  } catch (error) {
    if (!(error instanceof ApiError && error.status === 404)) throw error;
  }
}

export const useLive = (id: string) =>
  useQuery({
    queryKey: ['live', id],
    queryFn: () => api<{ live: Live }>(`/lives/${encodeURIComponent(id)}`).then(({ live }) => live),
    retry: (count, error) => count < 2 && !(error instanceof ApiError && error.status === 404), // эфира нет: спрашивать снова незачем
  });
