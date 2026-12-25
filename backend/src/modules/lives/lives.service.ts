// Правила прямого эфира: кто может начать, смотреть и закончить.
import { canViewContent } from '../../core/access.js';
import { AppError } from '../../core/errors.js';
import { mediaUrl } from '../../core/media-url.js';
import type { PrismaClient } from '../../generated/prisma/client.js';
import type { UserCard } from '../follows/follows.service.js';
import { nameInRoom, type Live, type LiveStore } from './lives.store.js';
import type { VideoRooms } from './video-rooms.js';

export type LiveView = { id: string; author: UserCard; isMine: boolean };
/** То, с чем браузер подключается к LiveKit. */
export type Entrance = { url: string; token: string };

export function createLives(db: PrismaClient, store: LiveStore, rooms: VideoRooms | undefined) {
  /** Чужой, скрытый и законченный эфир дают один ответ: посторонний не узнает, что эфир есть. */
  async function find(viewerId: string, id: string): Promise<Live> {
    const live = store.get(id);
    if (!live || !(await canViewContent(db, viewerId, live.ownerId))) throw new AppError(404, 'NOT_FOUND');
    if (!store.get(id)) throw new AppError(404, 'NOT_FOUND'); // эфир закончился, пока мы спрашивали базу
    return live;
  }

  async function view(live: Live, viewerId: string): Promise<LiveView> {
    const user = await db.user.findUnique({
      where: { id: live.ownerId }, select: { id: true, username: true, fullName: true, avatarId: true },
    });
    if (!user) throw new AppError(404, 'NOT_FOUND');
    const { avatarId, ...author } = user;
    return { id: live.id, author: { ...author, avatarUrl: mediaUrl(avatarId) }, isMine: live.ownerId === viewerId };
  }

  return {
    async start(ownerId: string): Promise<Entrance & { live: LiveView }> {
      if (!rooms) throw new AppError(503, 'LIVE_UNAVAILABLE');
      const old = store.ofOwner(ownerId);
      if (old) throw new AppError(409, 'ALREADY_LIVE', { id: old.id });

      // Место занимаем до первого await: два нажатия сразу не создадут два эфира.
      const live = store.add(ownerId);
      try {
        await askLiveKit(() => rooms.open(live.room));
        const token = await rooms.tokenFor('host', live.room, nameInRoom(live, ownerId));
        return { live: await view(live, ownerId), url: rooms.url, token };
      } catch (error) {
        store.remove(live.id);
        throw error;
      }
    },

    async get(viewerId: string, id: string): Promise<LiveView> {
      return view(await find(viewerId, id), viewerId);
    },

    async enter(viewerId: string, id: string): Promise<Entrance> {
      if (!rooms) throw new AppError(503, 'LIVE_UNAVAILABLE');
      const live = await find(viewerId, id);
      // Владелец уже в комнате. С токеном зрителя он выбил бы оттуда сам себя.
      if (live.ownerId === viewerId) throw new AppError(409, 'OWN_LIVE');
      return { url: rooms.url, token: await rooms.tokenFor('viewer', live.room, nameInRoom(live, viewerId)) };
    },

    async end(ownerId: string, id: string): Promise<void> {
      const live = store.get(id);
      if (!live || live.ownerId !== ownerId || !rooms) throw new AppError(404, 'NOT_FOUND');
      await askLiveKit(() => rooms.close(live.room)); // если не вышло, эфир остаётся в списке и его можно закончить снова
      store.remove(id);
    },
  };
}

/** Ошибку LiveKit не показываем никому: в ней могут быть адрес и ключ. В лог идёт только её имя. */
async function askLiveKit(work: () => Promise<void>): Promise<void> {
  try {
    await work();
  } catch (error) {
    console.error('LiveKit did not answer:', (error as Error).name);
    throw new AppError(503, 'LIVE_UNAVAILABLE');
  }
}
