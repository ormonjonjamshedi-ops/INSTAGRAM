// Saving a report. Only the admin reads it (modules/admin).
import { canViewPost, notBlocked, visibleComments } from '../../core/access.js';
import { AppError } from '../../core/errors.js';
import { Prisma, type PrismaClient, type ReportKind, type ReportReason } from '../../generated/prisma/client.js';

export type NewReport = { kind: ReportKind; id: string; reason: ReportReason };
type Target = { accusedId: string; postId?: string; commentId?: string };

/** A second report of the same thing is accepted silently, but not saved while the first one is new. */
export async function addReport(db: PrismaClient, myId: string, { kind, id, reason }: NewReport): Promise<void> {
  const target = await findTarget(db, myId, kind, id);
  if (!target) throw new AppError(404, 'NOT_FOUND');
  if (target.accusedId === myId) throw new AppError(400, 'CANNOT_REPORT_SELF');

  const same = { kind, reporterId: myId, ...target };
  try {
    await db.$transaction(async (tx) => {
      // Two presses at the same moment go one after another.
      await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${myId} FOR NO KEY UPDATE`;
      if ((await tx.report.count({ where: { ...same, status: 'NEW' } })) > 0) return;
      await tx.report.create({ data: { ...same, reason } });
    });
  } catch (error) {
    // P2003: it was deleted right after our check.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2003') throw new AppError(404, 'NOT_FOUND');
    throw error;
  }
}

/** Only what I see myself. A hidden thing and a missing one are both null. */
async function findTarget(db: PrismaClient, myId: string, kind: ReportKind, id: string): Promise<Target | null> {
  if (kind === 'USER') {
    const user = await db.user.findFirst({ where: { AND: [{ id }, notBlocked(myId)] }, select: { id: true } });
    return user && { accusedId: user.id };
  }
  if (kind === 'POST') {
    const post = (await canViewPost(db, myId, id)) ? await db.post.findUnique({ where: { id }, select: { authorId: true } }) : null;
    return post && { accusedId: post.authorId, postId: id };
  }
  const comment = await db.comment.findFirst({ where: { AND: [{ id }, visibleComments(myId)] }, select: { authorId: true, postId: true } });
  if (!comment || !(await canViewPost(db, myId, comment.postId))) return null;
  return { accusedId: comment.authorId, commentId: id };
}
