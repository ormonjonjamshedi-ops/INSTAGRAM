// What the admin sees and decides. The routes have checked already that he is the admin.
import { AppError } from '../../core/errors.js';
import { mediaUrl, photoFields, toPhoto, type PhotoView } from '../../core/media-url.js';
import { makeCursor, type Page } from '../../core/page.js';
import type { Prisma, PrismaClient, Report, ReportKind, ReportReason, ReportStatus } from '../../generated/prisma/client.js';
import { closeLines } from '../live/live.hub.js';
import { toPostViews, type PostView } from '../posts/posts.service.js';

type UserCard = { id: string; username: string; fullName: string; avatarUrl: string | null };
export type ReportView = {
  id: string;
  kind: ReportKind;
  reason: ReportReason;
  status: ReportStatus;
  createdAt: string;
  accused: UserCard & { isBanned: boolean; isAdmin: boolean };
  // null: another kind of report, or it is deleted already
  post: PostView | null;
  comment: { id: string; text: string; photo: PhotoView | null } | null;
};
export type Box = 'new' | 'closed';

// Never add the email, the phone or the birthday here.
const cardFields = { id: true, username: true, fullName: true, avatarId: true } satisfies Prisma.UserSelect;
const toCard = ({ avatarId, ...person }: Omit<UserCard, 'avatarUrl'> & { avatarId: string | null }): UserCard =>
  ({ ...person, avatarUrl: mediaUrl(avatarId) });

/** New reports: the oldest first, it has waited longest. Closed ones: the last decision first. */
export async function listReports(db: PrismaClient, adminId: string, box: Box, { limit, after }: Page) {
  const isNew = box === 'new';
  const [date, order, next] = isNew ? (['createdAt', 'asc', 'gt'] as const) : (['closedAt', 'desc', 'lt'] as const);
  const rows = await db.report.findMany({
    where: {
      status: isNew ? 'NEW' : { not: 'NEW' },
      ...(after && { OR: [{ [date]: { [next]: after.date } }, { [date]: after.date, id: { [next]: after.id } }] }),
    },
    orderBy: [{ [date]: order }, { id: order }],
    take: limit + 1, // one more row shows that there is a next part
    // Who has reported is not here: the admin decides about the thing, not about the person who has told.
    select: {
      id: true, kind: true, reason: true, status: true, createdAt: true, closedAt: true, postId: true,
      comment: { select: { id: true, text: true, photo: photoFields } },
      accused: { select: { ...cardFields, bannedAt: true, role: true } },
    },
  });
  const shown = rows.slice(0, limit);
  const last = shown.at(-1);
  // Without the usual check of rights: the admin sees a reported post of a private account too (R-073).
  const posts = new Map((await toPostViews(db, adminId, shown.flatMap((row) => row.postId ?? []))).map((post) => [post.id, post]));

  const items = shown.map(({ postId, comment, closedAt: _closedAt, createdAt, accused: { bannedAt, role, ...person }, ...row }): ReportView => ({
    ...row,
    createdAt: createdAt.toISOString(),
    accused: { ...toCard(person), isBanned: bannedAt !== null, isAdmin: role === 'ADMIN' },
    post: posts.get(postId ?? '') ?? null,
    comment: comment && { ...comment, photo: toPhoto(comment.photo) },
  }));
  return { items, nextCursor: rows.length > limit && last ? makeCursor({ date: last[date]!, id: last.id }) : null };
}

type Tx = Prisma.TransactionClient;

/** Gives a report that is still new. Decisions about one person wait for each other, so only the first one counts. */
async function takeNew(tx: Tx, id: string): Promise<Report> {
  await tx.$queryRaw`
    SELECT "id" FROM "User" WHERE "id" = (SELECT "accusedId" FROM "Report" WHERE "id" = ${id}) FOR NO KEY UPDATE`;
  const report = await tx.report.findUnique({ where: { id } });
  if (!report) throw new AppError(404, 'NOT_FOUND');
  if (report.status !== 'NEW') throw new AppError(409, 'ALREADY_CLOSED');
  return report;
}

/** This report and the other ones about the same thing. When the thing is gone, only this one. */
function aboutTheSame({ id, kind, accusedId, postId, commentId }: Report): Prisma.ReportWhereInput {
  if (kind === 'USER') return { kind, accusedId };
  if (postId) return { postId };
  return commentId ? { commentId } : { id };
}

const close = (tx: Tx, which: Prisma.ReportWhereInput, status: 'RESOLVED' | 'REJECTED') =>
  tx.report.updateMany({ where: { AND: [which, { status: 'NEW' }] }, data: { status, closedAt: new Date() } });

/** Deletes the post or the comment for everybody. The database removes the files, replies and likes itself. */
export async function deleteReported(db: PrismaClient, id: string): Promise<void> {
  await db.$transaction(async (tx) => {
    const report = await takeNew(tx, id);
    if (report.kind === 'USER') throw new AppError(400, 'VALIDATION_ERROR'); // an account is banned, not deleted
    await close(tx, aboutTheSame(report), 'RESOLVED'); // before deleting: after it the reports forget the thing
    const { count } = report.kind === 'POST'
      ? await tx.post.deleteMany({ where: { id: report.postId ?? '' } })
      : await tx.comment.deleteMany({ where: { id: report.commentId ?? '' } });
    if (count === 0) throw new AppError(404, 'NOT_FOUND'); // the owner has deleted it himself
  });
}

export async function rejectReports(db: PrismaClient, id: string): Promise<void> {
  await db.$transaction(async (tx) => {
    await close(tx, aboutTheSame(await takeNew(tx, id)), 'REJECTED');
  });
}

/** The person is out everywhere at once and cannot enter. His posts and comments stay (R-074). */
export async function banAccused(db: PrismaClient, id: string): Promise<void> {
  const userId = await db.$transaction(async (tx) => {
    const { accusedId } = await takeNew(tx, id);
    const { count } = await tx.user.updateMany({ where: { id: accusedId, role: 'USER' }, data: { bannedAt: new Date() } });
    if (count === 0) throw new AppError(403, 'CANNOT_BAN_ADMIN');
    await tx.session.deleteMany({ where: { userId: accusedId } });
    await close(tx, { OR: [{ id }, { kind: 'USER', accusedId }] }, 'RESOLVED');
    return accusedId;
  });
  closeLines((owner) => owner.userId === userId);
}

export async function unban(db: PrismaClient, userId: string): Promise<void> {
  await db.user.updateMany({ where: { id: userId }, data: { bannedAt: null } });
}

/** The last banned person is the first. */
export async function listBanned(db: PrismaClient, { limit, after }: Page) {
  const rows = await db.user.findMany({
    where: {
      bannedAt: { not: null },
      ...(after && { OR: [{ bannedAt: { lt: after.date } }, { bannedAt: after.date, id: { lt: after.id } }] }),
    },
    orderBy: [{ bannedAt: 'desc' }, { id: 'desc' }],
    take: limit + 1,
    select: { ...cardFields, bannedAt: true },
  });
  const shown = rows.slice(0, limit);
  const last = shown.at(-1);
  return {
    items: shown.map(({ bannedAt: _bannedAt, ...person }) => toCard(person)),
    nextCursor: rows.length > limit && last ? makeCursor({ date: last.bannedAt!, id: last.id }) : null,
  };
}
