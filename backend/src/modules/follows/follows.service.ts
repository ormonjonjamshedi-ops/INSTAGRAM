// Правила подписок: кто на кого подписан и чей запрос ещё ждёт ответа.
import { canViewContent, notBlocked, refuseBlocked } from '../../core/access.js';
import { AppError } from '../../core/errors.js';
import { makeCursor, type Page } from '../../core/page.js';
import type { PrismaClient } from '../../generated/prisma/client.js';
import { openForFollower } from '../conversations/conversations.service.js';

/** Что показывает кнопка: подписаться, запрос отправлен, вы подписаны. */
export type FollowState = 'none' | 'requested' | 'following';

/** Подписывает меня на человека. На закрытый аккаунт уходит запрос. */
export async function follow(db: PrismaClient, myId: string, targetId: string): Promise<FollowState> {
  if (myId === targetId) throw new AppError(400, 'CANNOT_FOLLOW_SELF');

  const state = await db.$transaction(async (tx) => {
    // Блокируем строку человека, чтобы он не закрыл аккаунт посреди нашей подписки.
    const [target] = await tx.$queryRaw<{ isPrivate: boolean }[]>`
      SELECT "isPrivate" FROM "User" WHERE "id" = ${targetId} FOR NO KEY UPDATE`;
    if (!target) throw new AppError(404, 'NOT_FOUND');
    // After the lock: a block of this very moment is saved already, or it will delete our follow.
    if ((await tx.user.count({ where: { AND: [{ id: targetId }, notBlocked(myId)] } })) === 0) throw new AppError(404, 'NOT_FOUND');

    const pair = { followerId: myId, targetId };
    const old = await tx.follow.findUnique({ where: { followerId_targetId: pair }, select: { status: true } });
    // Принятая подписка остаётся принятой, даже если аккаунт потом закрыли.
    if (old?.status === 'ACCEPTED') return 'following';

    const status = target.isPrivate ? 'PENDING' : 'ACCEPTED';
    // upsert: создаёт строку, а если старый запрос уже есть, меняет его статус.
    await tx.follow.upsert({
      where: { followerId_targetId: pair },
      create: { ...pair, status },
      update: { status },
    });
    return status === 'ACCEPTED' ? 'following' : 'requested';
  });
  await openForFollower(db, myId, targetId); // his message is not a request any more
  return state;
}

/** Убирает мою подписку или мой запрос. Если их нет, ничего не происходит. */
export async function unfollow(db: PrismaClient, myId: string, targetId: string): Promise<void> {
  await db.follow.deleteMany({ where: { followerId: myId, targetId } });
}

/** Что видно о человеке в списках. Почту и телефон сюда не добавлять. */
export type UserCard = { id: string; username: string; fullName: string; avatarUrl: string | null };
const cardFields = { id: true, username: true, fullName: true, avatarId: true } as const;

function toCard(user: { id: string; username: string; fullName: string; avatarId: string | null }): UserCard {
  const { id, username, fullName, avatarId } = user;
  return { id, username, fullName, avatarUrl: avatarId && `/api/media/${avatarId}` };
}

/** Запросы, которые ждут моего ответа: новые сверху. total нужен для числа в меню. */
export async function listRequests(db: PrismaClient, myId: string, { limit, after }: Page) {
  const waiting = { targetId: myId, status: 'PENDING' } as const;
  const [total, rows] = await Promise.all([
    db.follow.count({ where: waiting }),
    db.follow.findMany({
      where: {
        ...waiting,
        // Следующая страница: всё, что старше последней показанной строки.
        ...(after && {
          OR: [{ createdAt: { lt: after.date } }, { createdAt: after.date, followerId: { lt: after.id } }],
        }),
      },
      orderBy: [{ createdAt: 'desc' }, { followerId: 'desc' }],
      take: limit + 1, // одна лишняя строка показывает, что есть ещё страница
      select: { createdAt: true, follower: { select: cardFields } },
    }),
  ]);

  const shown = rows.slice(0, limit);
  const last = shown.at(-1);
  const hasMore = rows.length > limit;
  return {
    items: shown.map((row) => toCard(row.follower)),
    nextCursor: hasMore && last ? makeCursor({ date: last.createdAt, id: last.follower.id }) : null,
    total,
  };
}

/** Принимает запрос: человек становится моим подписчиком. */
export async function acceptRequest(db: PrismaClient, myId: string, followerId: string): Promise<void> {
  const { count } = await db.follow.updateMany({
    where: { followerId, targetId: myId, status: 'PENDING' }, // только запрос ко мне
    data: { status: 'ACCEPTED' },
  });
  if (count === 0) throw new AppError(404, 'NOT_FOUND');
}

/** Отклоняет запрос: строка удаляется, и человек может попросить снова. */
export async function rejectRequest(db: PrismaClient, myId: string, followerId: string): Promise<void> {
  const { count } = await db.follow.deleteMany({ where: { followerId, targetId: myId, status: 'PENDING' } });
  if (count === 0) throw new AppError(404, 'NOT_FOUND');
}

/** Закрыт ли мой аккаунт? Новый аккаунт всегда открыт: так записано в базе. */
export async function getPrivacy(db: PrismaClient, myId: string): Promise<boolean> {
  const me = await db.user.findUniqueOrThrow({ where: { id: myId }, select: { isPrivate: true } });
  return me.isPrivate;
}

/**
 * Открывает или закрывает мой аккаунт. Подписки специально не трогаем:
 * подписчики остаются, а старые запросы ждут моего ответа.
 */
export async function setPrivacy(db: PrismaClient, myId: string, isPrivate: boolean): Promise<void> {
  await db.$transaction(async (tx) => {
    const { count } = await tx.user.updateMany({ where: { id: myId, isPrivate: !isPrivate }, data: { isPrivate } });
    if (count === 0 || !isPrivate) return; // nothing changed, or the account is open now
    // Whoever saved my posts before this moment still sees them (R-024).
    await tx.savedPost.updateMany({ where: { post: { authorId: myId } }, data: { keepVisible: true } });
  });
}

/** Поля человека для списка с кнопкой подписки: что вернуть из базы и как это показать. */
export const personFieldsFor = (myId: string) => ({
  ...cardFields,
  isPrivate: true,
  followers: { where: { followerId: myId }, select: { status: true } }, // моя подписка на этого человека
} as const);
type PersonRow = Parameters<typeof toCard>[0] & Parameters<typeof followStateOf>[0];
export const toPerson = (user: PersonRow): Person => ({ ...toCard(user), followState: followStateOf(user) });

export type Person = UserCard & { followState: FollowState };
type Side = 'followers' | 'following';

/** Подписчики или подписки человека: только принятые, новые сверху. */
export async function listPeople(db: PrismaClient, myId: string, username: string, side: Side, { limit, after }: Page) {
  const owner = await db.user.findUnique({ where: { username: username.toLowerCase() }, select: { id: true } });
  if (!owner) throw new AppError(404, 'NOT_FOUND');
  await refuseBlocked(db, myId, owner.id);
  if (!(await canViewContent(db, myId, owner.id))) throw new AppError(403, 'PRIVATE_ACCOUNT');

  // Подписчики: те, кто подписан на владельца. Подписки: те, на кого подписан он сам.
  const isFollowers = side === 'followers';
  const idField = isFollowers ? 'followerId' : 'targetId';
  const personFields = personFieldsFor(myId);

  const rows = await db.follow.findMany({
    where: {
      ...(isFollowers ? { targetId: owner.id } : { followerId: owner.id }),
      [isFollowers ? 'follower' : 'target']: notBlocked(myId),
      status: 'ACCEPTED',
      ...(after && {
        OR: [{ createdAt: { lt: after.date } }, { createdAt: after.date, [idField]: { lt: after.id } }],
      }),
    },
    orderBy: [{ createdAt: 'desc' }, { [idField]: 'desc' }],
    take: limit + 1,
    select: { createdAt: true, follower: { select: personFields }, target: { select: personFields } },
  });

  const people = rows.slice(0, limit).map((row) => ({ date: row.createdAt, user: isFollowers ? row.follower : row.target }));
  const last = people.at(-1);
  const items: Person[] = people.map(({ user }) => toPerson(user));
  return { items, nextCursor: rows.length > limit && last ? makeCursor({ date: last.date, id: last.user.id }) : null };
}

/** Какую кнопку показать мне рядом с человеком. Профиль тоже спрашивает здесь. */
export function followStateOf(user: { isPrivate: boolean; followers: { status: 'PENDING' | 'ACCEPTED' }[] }): FollowState {
  const mine = user.followers[0];
  if (mine?.status === 'ACCEPTED') return 'following';
  // Аккаунт открыли, пока запрос ждал: снова показываем кнопку «подписаться».
  return mine && user.isPrivate ? 'requested' : 'none';
}

/** Убирает подписчика из моего списка. */
export async function removeFollower(db: PrismaClient, myId: string, followerId: string): Promise<void> {
  await db.follow.deleteMany({ where: { followerId, targetId: myId, status: 'ACCEPTED' } });
}

/** Числа для профиля. Их видит и чужой, поэтому прав здесь не проверяем. */
export async function followCounts(db: PrismaClient, userId: string): Promise<{ followers: number; following: number }> {
  const [followers, following] = await Promise.all([
    db.follow.count({ where: { targetId: userId, status: 'ACCEPTED' } }),
    db.follow.count({ where: { followerId: userId, status: 'ACCEPTED' } }),
  ]);
  return { followers, following };
}

/** Люди, на которых я ещё не подписан: новые в проекте сверху. */
export async function listSuggestions(db: PrismaClient, myId: string, { limit, after }: Page) {
  const users = await db.user.findMany({
    where: {
      ...notBlocked(myId),
      id: { not: myId }, // себя не показываем
      followers: { none: { followerId: myId, status: 'ACCEPTED' } }, // моих подписок тоже нет
      ...(after && {
        OR: [{ createdAt: { lt: after.date } }, { createdAt: after.date, id: { lt: after.id } }],
      }),
    },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: limit + 1,
    select: {
      ...cardFields,
      createdAt: true,
      isPrivate: true,
      followers: { where: { followerId: myId }, select: { status: true } },
    },
  });

  const shown = users.slice(0, limit);
  const last = shown.at(-1);
  const items: Person[] = shown.map((user) => ({ ...toCard(user), followState: followStateOf(user) }));
  return { items, nextCursor: users.length > limit && last ? makeCursor({ date: last.createdAt, id: last.id }) : null };
}
