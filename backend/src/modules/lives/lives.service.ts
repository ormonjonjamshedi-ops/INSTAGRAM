// Правила прямого эфира: кто может начать, смотреть, писать и закончить.
import { randomUUID } from 'node:crypto';
import { canViewContent, notBlocked, openTo } from '../../core/access.js';
import { AppError } from '../../core/errors.js';
import { mediaUrl } from '../../core/media-url.js';
import type { PrismaClient } from '../../generated/prisma/client.js';
import type { UserCard } from '../follows/follows.service.js';
import { createLimit } from './lives.limit.js';
import { createStore, newPerson, siteMark, type Live, type Person } from './lives.store.js';
import { MAX_VIEWERS, TOKEN_LIFE, type VideoRooms } from './video-rooms.js';

const SECOND = 1000;
/** Столько человек может пропадать из комнаты: у телефона моргнул интернет (018-AC4, 018-AC13). */
const MAX_BREAK = 30 * SECOND;
/** Столько ждём того, кто взял токен и ещё не вошёл. Потом токен всё равно уже не действует. */
const MAX_WAY = TOKEN_LIFE * SECOND;

export type LiveView = { id: string; author: UserCard; isMine: boolean };
/** То, с чем браузер подключается к LiveKit. */
export type Entrance = { url: string; token: string };
/** Кто спрашивает: человек и его сессия. */
export type Caller = { id: string; tokenHash: string };
/** Что приходит всем в эфире. */
type LiveMessage = { kind: 'comment'; id: string; author: UserCard; text: string } | { kind: 'heart'; id: string };

export type Lives = ReturnType<typeof createLives>;

const cardFields = { id: true, username: true, fullName: true, avatarId: true } as const;
type Row = { id: string; username: string; fullName: string; avatarId: string | null };
const toCard = ({ avatarId, ...user }: Row): UserCard => ({ ...user, avatarUrl: mediaUrl(avatarId) });

/** Человек не вошёл или пропал, и ждать его больше не надо. */
const isLost = ({ tokenAt, seenAt }: Person, now: number) =>
  seenAt !== undefined && seenAt >= tokenAt ? now - seenAt >= MAX_BREAK : now - tokenAt >= MAX_WAY;

export function createLives(db: PrismaClient, appOrigin: string, rooms?: VideoRooms) {
  const store = createStore(siteMark(appOrigin));
  const limitComments = createLimit(2);
  const limitHearts = createLimit(5);

  function needRooms(): VideoRooms {
    if (!rooms) throw new AppError(503, 'LIVE_UNAVAILABLE');
    return rooms;
  }

  /** Чужой, скрытый и законченный эфир дают один ответ: посторонний не узнает, что эфир есть. */
  async function find(viewerId: string, id: string): Promise<Live> {
    const live = store.get(id);
    if (!live || !(await canViewContent(db, viewerId, live.ownerId))) throw new AppError(404, 'NOT_FOUND');
    if (!store.get(id)) throw new AppError(404, 'NOT_FOUND'); // эфир закончился, пока мы спрашивали базу
    return live;
  }

  async function cardOf(userId: string): Promise<UserCard> {
    const user = await db.user.findUnique({ where: { id: userId }, select: cardFields });
    if (!user) throw new AppError(404, 'NOT_FOUND');
    return toCard(user);
  }

  const view = async (live: Live, viewerId: string): Promise<LiveView> =>
    ({ id: live.id, author: await cardOf(live.ownerId), isMine: live.ownerId === viewerId });

  /** Писать и посылать сердца может только тот, кто сам в эфире. */
  async function findMine(me: Caller, id: string): Promise<Live> {
    const live = await find(me.id, id);
    if (live.ownerId !== me.id && !live.viewers.has(me.id)) throw new AppError(404, 'NOT_FOUND');
    return live;
  }

  /** Сессия жива, и человек не забанен: то же правило, что у requireUser. */
  const hasSession = async ({ tokenHash }: Person) =>
    (await db.session.count({ where: { tokenHash, expiresAt: { gt: new Date() }, user: { bannedAt: null } } })) > 0;

  async function close(live: Live): Promise<void> {
    await needRooms().close(live.room); // если не вышло, эфир остаётся в списке, и его можно закончить снова
    store.remove(live.id);
  }

  /** Отмечает, кто в комнате, и освобождает места ушедших. */
  function note(live: Live, present: Set<string>, now: number): void {
    for (const person of [live.owner, ...live.viewers.values()]) if (present.has(person.name)) person.seenAt = now;
    for (const [userId, person] of live.viewers) if (isLost(person, now)) live.viewers.delete(userId);
  }

  async function sweepOne(live: Live, now: number): Promise<void> {
    const { room, owner, ownerId, viewers } = live;
    const present = new Set(await needRooms().people(room));
    note(live, present, now);
    if (now - (owner.seenAt ?? owner.tokenAt) >= MAX_BREAK) return close(live);
    if (!(await hasSession(owner))) return close(live);

    for (const [userId, person] of [...viewers]) {
      if ((await hasSession(person)) && (await canViewContent(db, userId, ownerId))) continue;
      await needRooms().putOut(room, person.name); // ошибка: человек остаётся в списке, и следующий проход повторит
      present.delete(person.name);
      if (viewers.get(userId) === person) viewers.delete(userId);
    }

    // В комнате только те, кого мы знаем. Например, человек потерял место, а его браузер вернулся сам.
    const known = new Set([owner, ...viewers.values()].map(({ name }) => name));
    for (const name of present) if (!known.has(name)) await needRooms().putOut(room, name);
  }

  return {
    isOn: rooms !== undefined,

    async start(me: Caller): Promise<Entrance & { live: LiveView }> {
      const { url, open, tokenFor } = needRooms();
      const old = store.ofOwner(me.id);
      if (old) throw new AppError(409, 'ALREADY_LIVE', { id: old.id });

      // Место занимаем до первого await: два нажатия сразу не создадут два эфира.
      const live = store.add(me.id, me.tokenHash, Date.now());
      try {
        await askLiveKit(() => open(live.room));
        const token = await tokenFor('host', live.room, live.owner.name);
        return { live: await view(live, me.id), url, token };
      } catch (error) {
        store.remove(live.id);
        throw error;
      }
    },

    /** Эфиры тех, на кого я подписан. Подписка только выбирает, право дают openTo и notBlocked внутри него. */
    async list(viewerId: string): Promise<LiveView[]> {
      const lives = store.all().reverse(); // новые первыми
      if (lives.length === 0) return [];
      const owners = await db.user.findMany({
        where: { AND: [
          { id: { in: lives.map(({ ownerId }) => ownerId) } },
          { followers: { some: { followerId: viewerId, status: 'ACCEPTED' } } },
          openTo(viewerId),
        ] },
        select: cardFields,
      });
      const cards = new Map(owners.map((owner) => [owner.id, toCard(owner)]));
      return lives.flatMap(({ id, ownerId }) => {
        const author = cards.get(ownerId);
        return author ? [{ id, author, isMine: false }] : [];
      });
    },

    get: async (viewerId: string, id: string): Promise<LiveView> => view(await find(viewerId, id), viewerId),

    async enter(me: Caller, id: string): Promise<Entrance> {
      const { url, people, tokenFor } = needRooms();
      const live = await find(me.id, id);
      // Владелец уже в комнате. С токеном зрителя он выбил бы оттуда сам себя.
      if (live.ownerId === me.id) throw new AppError(409, 'OWN_LIVE');

      const isFull = () => !live.viewers.has(me.id) && live.viewers.size >= MAX_VIEWERS;
      if (isFull()) {
        let present: string[] = [];
        await askLiveKit(async () => { present = await people(live.room); });
        note(live, new Set(present), Date.now());
      }
      // Отсюда и до viewers.set нет await: шестой не проскочит вместе с пятым.
      if (isFull()) throw new AppError(409, 'LIVE_FULL');
      if (!store.get(id)) throw new AppError(404, 'NOT_FOUND');
      const person = { ...(live.viewers.get(me.id) ?? newPerson(me.tokenHash, 0)), tokenHash: me.tokenHash, tokenAt: Date.now() };
      live.viewers.set(me.id, person);
      return { url, token: await tokenFor('viewer', live.room, person.name) };
    },

    async comment(me: Caller, id: string, text: string): Promise<void> {
      const { tell } = needRooms();
      const live = await findMine(me, id);
      limitComments(me.id);
      // Имя берём из сессии. Люди с блоком между ними комментариев друг друга не видят, как и под постом.
      const ids = [live.ownerId, ...live.viewers.keys()];
      const [author, readers] = await Promise.all([
        cardOf(me.id),
        db.user.findMany({ where: { AND: [{ id: { in: ids } }, notBlocked(me.id)] }, select: { id: true } }),
      ]);
      const names = readers.flatMap((reader) => (reader.id === live.ownerId ? live.owner : live.viewers.get(reader.id))?.name ?? []);
      const message: LiveMessage = { kind: 'comment', id: randomUUID(), author, text };
      await askLiveKit(() => tell(live.room, names, message));
    },

    async heart(me: Caller, id: string): Promise<void> {
      const { tell } = needRooms();
      const live = await findMine(me, id);
      limitHearts(me.id);
      const message: LiveMessage = { kind: 'heart', id: randomUUID() };
      await askLiveKit(() => tell(live.room, [live.owner, ...live.viewers.values()].map(({ name }) => name), message));
    },

    async end(ownerId: string, id: string): Promise<void> {
      const live = store.get(id);
      if (!live || live.ownerId !== ownerId) throw new AppError(404, 'NOT_FOUND');
      await askLiveKit(() => close(live));
    },

    /** Один проход раз в 10 секунд: выводит тех, кто потерял право, и заканчивает брошенные эфиры. */
    async sweep(now = Date.now()): Promise<void> {
      await Promise.all(store.all().map((live) => sweepOne(live, now).catch(logName)));
    },

    /** После перезапуска список пуст, а комнаты в LiveKit остались, и права в них никто не проверяет. Закрываем их. */
    async closeOld(): Promise<void> {
      const names = await needRooms().list(store.roomStart);
      const mine = new Set(store.all().map(({ room }) => room));
      for (const name of names) if (!mine.has(name)) await needRooms().close(name);
    },
  };
}

/** Ошибку LiveKit не показываем никому: в ней могут быть адрес и ключ. В лог идёт только её имя. */
const logName = (error: unknown) => console.error('LiveKit did not answer:', (error as Error).name);

async function askLiveKit(work: () => Promise<void>): Promise<void> {
  try {
    await work();
  } catch (error) {
    logName(error);
    throw new AppError(503, 'LIVE_UNAVAILABLE');
  }
}
