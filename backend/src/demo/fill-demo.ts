// Fills the database with the people and the posts from demo-content.ts (feature 022).
// Every demo thing has a constant id, so a second run knows what is already there and doubles nothing.
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { hashPassword, isPasswordRight } from '../core/password.js';
import type { Prisma, PrismaClient } from '../generated/prisma/client.js';
import { newPassword } from '../modules/auth/auth.rules.js';
import { findHashtags } from '../modules/posts/hashtags.js';
import { people, posts, type DemoPost } from './demo-content.js';

type Tx = Prisma.TransactionClient;

const DAY = 24 * 60 * 60 * 1000;
const LOCK = 22; // any number, but always the same: two runs at once wait for each other
const FILES = new URL('../../demo/', import.meta.url);

/** An error with a text that is safe to show: no passwords, no addresses. */
export class DemoError extends Error {}

/** The same name always gives the same id. It has the form of a normal UUID. */
export function demoId(name: string): string {
  const hash = createHash('sha256').update(`lahza-demo:${name}`).digest('hex');
  return `${hash.slice(0, 8)}-${hash.slice(8, 12)}-5${hash.slice(13, 16)}-a${hash.slice(17, 20)}-${hash.slice(20, 32)}`;
}
const personId = (username: string) => demoId(`person:${username}`);
const postId = (key: string) => demoId(`post:${key}`);

/** .example addresses and +999 numbers belong to nobody in the world. */
const contacts = people.map((person, index) => ({
  username: person.username,
  email: `${person.username}@lahza.example`,
  phone: `+9990000000${String(index + 1).padStart(2, '0')}`,
}));

export async function fillDemo(db: PrismaClient, password: string | undefined, now = new Date()): Promise<void> {
  if (!password) throw new DemoError('Missing setting: DEMO_PASSWORD');
  if (!newPassword.safeParse(password).success) throw new DemoError('Invalid setting: DEMO_PASSWORD is too short');

  // All or nothing: an error in the middle takes everything back.
  await db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(${LOCK}::bigint)`;
    await refuseTakenNames(tx);
    await addPeople(tx, now);
    await setPassword(tx, password);
    await addFollows(tx);
    const mayReact = await readRights(tx);
    for (const post of posts) await addPost(tx, post, now);
    for (const [index, post] of posts.entries()) await addReactions(tx, post, index, now, mayReact);
  }, { maxWait: 60_000, timeout: 5 * 60_000 }); // the free server is slow
}

/** A real person may already have one of our names. Then we touch nothing. */
async function refuseTakenNames(tx: Tx): Promise<void> {
  const real = await tx.user.findMany({
    where: {
      id: { notIn: people.map((person) => personId(person.username)) },
      OR: [
        { username: { in: contacts.map((one) => one.username) } },
        { email: { in: contacts.map((one) => one.email) } },
        { phone: { in: contacts.map((one) => one.phone) } },
      ],
    },
    select: { username: true, email: true, phone: true },
  });
  const taken = contacts.filter((one) =>
    real.some((user) => user.username === one.username || user.email === one.email || user.phone === one.phone));
  if (taken.length > 0) {
    throw new DemoError(`This username belongs to a real person: ${taken.map((one) => one.username).join(', ')}`);
  }
}

async function addPeople(tx: Tx, now: Date): Promise<void> {
  await tx.user.createMany({
    data: people.map(({ username, fullName, bio, isPrivate }, index) => ({
      ...contacts[index]!, id: personId(username), fullName, bio, isPrivate: isPrivate ?? false,
      passwordHash: '', // no password fits it; setPassword writes the real one in the same transaction
      createdAt: new Date(now.getTime() - 60 * DAY),
    })),
    skipDuplicates: true,
  });

  const withoutFace = await tx.user.findMany({
    where: { id: { in: people.map((person) => personId(person.username)) }, avatarId: null },
    select: { id: true },
  });
  for (const { username } of people) {
    const ownerId = personId(username);
    if (!withoutFace.some((user) => user.id === ownerId)) continue;
    const mediaId = await addFile(tx, { id: demoId(`face:${username}`), ownerId, file: `face-${username.split('.')[0]}.webp`, createdAt: now });
    await tx.user.update({ where: { id: ownerId }, data: { avatarId: mediaId } });
  }
}

/** All demo people have the password from the settings, also after the setting was changed. */
async function setPassword(tx: Tx, password: string): Promise<void> {
  const users = await tx.user.findMany({
    where: { id: { in: people.map((person) => personId(person.username)) } },
    select: { id: true, passwordHash: true },
  });
  // They share one hash, so one slow check is enough for all of them.
  const right = new Map<string, boolean>();
  for (const { passwordHash } of users) {
    if (!right.has(passwordHash)) right.set(passwordHash, await isPasswordRight(password, passwordHash));
  }
  const old = users.filter((user) => !right.get(user.passwordHash)).map((user) => user.id);
  if (old.length === 0) return;

  await tx.user.updateMany({ where: { id: { in: old } }, data: { passwordHash: await hashPassword(password) } });
  await tx.session.deleteMany({ where: { userId: { in: old } } }); // who knew the old password must log in again
}

async function addFollows(tx: Tx): Promise<void> {
  const rows = (names: string[] = [], follower: string, status: 'ACCEPTED' | 'PENDING') =>
    names.map((target) => ({ followerId: personId(follower), targetId: personId(target), status }));
  await tx.follow.createMany({
    data: people.flatMap((one) => [...rows(one.follows, one.username, 'ACCEPTED'), ...rows(one.asksToFollow, one.username, 'PENDING')]),
    skipDuplicates: true,
  });
}

type MayReact = (who: string, author: string) => boolean;

/** To a private account only its followers may react. Somebody could change the accounts, so we ask the database. */
async function readRights(tx: Tx): Promise<MayReact> {
  const ids = people.map((person) => personId(person.username));
  const closed = await tx.user.findMany({ where: { id: { in: ids }, isPrivate: true }, select: { id: true } });
  const follows = await tx.follow.findMany({ where: { targetId: { in: closed.map((user) => user.id) }, status: 'ACCEPTED' } });
  return (who, author) =>
    who === author
    || !closed.some((user) => user.id === personId(author))
    || follows.some((row) => row.followerId === personId(who) && row.targetId === personId(author));
}

const timeOf = (post: DemoPost, now: Date) => new Date(now.getTime() - post.daysAgo * DAY);

async function addPost(tx: Tx, post: DemoPost, now: Date): Promise<void> {
  const id = postId(post.key);
  if (await tx.post.findUnique({ where: { id }, select: { id: true } })) return;

  const createdAt = timeOf(post, now);
  await tx.post.create({ data: { id, authorId: personId(post.by), caption: post.caption, createdAt } });
  const files = post.video ? [`${post.video}.mp4`] : post.photos.map((photo) => `${photo}.webp`);
  for (const [position, file] of files.entries()) {
    await addFile(tx, { id: demoId(`photo:${post.key}:${position}`), ownerId: personId(post.by), file, createdAt, postId: id, position });
  }

  const names = findHashtags(post.caption);
  await tx.hashtag.createMany({ data: names.map((name) => ({ name })), skipDuplicates: true });
  const hashtags = await tx.hashtag.findMany({ where: { name: { in: names } }, select: { id: true } });
  await tx.postHashtag.createMany({ data: hashtags.map((hashtag) => ({ postId: id, hashtagId: hashtag.id })) });
}

type DemoFile = { id: string; ownerId: string; file: string; createdAt: Date; postId?: string; position?: number };

async function addFile(tx: Tx, { file, ...row }: DemoFile): Promise<string> {
  const data = await readFile(new URL(file, FILES));
  const about = file.endsWith('.mp4')
    ? { kind: 'VIDEO' as const, mimeType: 'video/mp4', ...mp4Size(data) }
    : { kind: 'IMAGE' as const, mimeType: 'image/webp', ...webpSize(data) };
  // The file may be left without its post, for example after an edit.
  await tx.media.deleteMany({ where: { id: row.id } });
  await tx.media.create({
    data: { ...row, ...about, sizeBytes: data.length, blob: { create: { data: new Uint8Array(data) } } },
  });
  return row.id;
}

/** A simple WebP file keeps its width and height in bytes 26 to 29. */
export function webpSize(file: Buffer): { width: number; height: number } {
  if (file.toString('latin1', 8, 16) !== 'WEBPVP8 ') throw new Error('The demo photo is not a simple WebP file');
  return { width: file.readUInt16LE(26) & 0x3fff, height: file.readUInt16LE(28) & 0x3fff };
}

/** An MP4 file keeps its length in the box mvhd, and the size of the picture at the end of the first box tkhd. */
export function mp4Size(file: Buffer): { width: number; height: number; durationSec: number } {
  const film = file.indexOf('mvhd') + 4;
  const track = file.indexOf('tkhd') + 4;
  // The first byte is the version. Our videos have version 0, where the numbers take 4 bytes.
  if (film < 4 || track < 4 || file[film] !== 0 || file[track] !== 0) throw new Error('The demo video is not a simple MP4 file');
  return {
    width: file.readUInt16BE(track + 76),
    height: file.readUInt16BE(track + 80),
    durationSec: file.readUInt32BE(film + 16) / file.readUInt32BE(film + 12),
  };
}

/** Likes, comments, saves and reposts of one post. */
async function addReactions(tx: Tx, post: DemoPost, index: number, now: Date, mayReact: MayReact): Promise<void> {
  const id = postId(post.key);
  const isAllowed = (who: string) => mayReact(who, post.by);

  // Who can like: everybody, or only the followers of a private account. Every post starts from another person.
  const isClosed = people.some((person) => person.username === post.by && person.isPrivate);
  const readers = people
    .filter((one) => one.username !== post.by && (!isClosed || one.follows.includes(post.by)))
    .map((one) => one.username);
  const pick = (count = 0, start: number) =>
    Array.from({ length: Math.min(count, readers.length) }, (_, i) => readers[(start + i) % readers.length]!).filter(isAllowed);

  // The reactions come one after another in the first two days of the post, never in the future.
  const start = timeOf(post, now).getTime();
  const span = Math.min(now.getTime() - start, 2 * DAY);
  const all = post.comments.flatMap((comment, c) => [
    { ...comment, id: demoId(`comment:${post.key}:${c}`), parent: undefined },
    ...(comment.replies ?? []).map((reply, r) => ({ ...reply, id: demoId(`comment:${post.key}:${c}:${r}`), parent: { id: demoId(`comment:${post.key}:${c}`), by: comment.by } })),
  ]).map((comment, i, list) => ({ ...comment, createdAt: new Date(start + (span * (i + 1)) / (list.length + 1)) }))
    .filter((comment) => isAllowed(comment.by) && (!comment.parent || isAllowed(comment.parent.by)));

  const likes = pick(post.likes, index);
  await tx.postLike.createMany({
    data: likes.map((who, i) => ({ userId: personId(who), postId: id, createdAt: new Date(start + (span * (i + 1)) / (likes.length + 1)) })),
    skipDuplicates: true,
  });
  const row = ({ id: commentId, by, text, createdAt, parent }: (typeof all)[number]) =>
    ({ id: commentId, postId: id, authorId: personId(by), parentId: parent?.id ?? null, text, createdAt });
  await tx.comment.createMany({ data: all.filter((comment) => !comment.parent).map(row), skipDuplicates: true });
  await tx.comment.createMany({ data: all.filter((comment) => comment.parent).map(row), skipDuplicates: true });
  await tx.commentLike.createMany({
    data: all.flatMap((comment, i) => pick(comment.likes, index + i).filter((who) => who !== comment.by)
      .map((who) => ({ userId: personId(who), commentId: comment.id, createdAt: comment.createdAt }))),
    skipDuplicates: true,
  });

  const later = new Date(start + span);
  await tx.savedPost.createMany({
    data: (post.savedBy ?? []).filter(isAllowed).map((who) => ({ userId: personId(who), postId: id, createdAt: later })),
    skipDuplicates: true,
  });
  const authorIsClosed = await tx.user.count({ where: { id: personId(post.by), isPrivate: true } });
  if (authorIsClosed) return; // nobody can repost a private account
  await tx.repost.createMany({
    data: (post.repostedBy ?? []).map((who) => ({ id: demoId(`repost:${post.key}:${who}`), userId: personId(who), postId: id, createdAt: later })),
    skipDuplicates: true,
  });
}
