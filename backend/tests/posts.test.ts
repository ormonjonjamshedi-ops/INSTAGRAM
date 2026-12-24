import { beforeEach, describe, expect, it } from 'vitest';
import { toPostViews } from '../src/modules/posts/posts.service.js';
import { db, newUser, setAvatar, type TestUser } from './support/people.js';

let anna: TestUser;
let bobur: TestUser;

beforeEach(async () => {
  await db.user.deleteMany();
  await db.hashtag.deleteMany();
  anna = await newUser('anna');
  bobur = await newUser('bobur');
});

const setPrivate = (user: TestUser) => db.user.update({ where: { id: user.id }, data: { isPrivate: true } });

/** Puts a post straight into the database, without files if `media` is not given. */
async function newPost(author: TestUser, caption = '', media: ('IMAGE' | 'VIDEO')[] = []): Promise<string> {
  const files = media.map((kind, position) => ({
    ownerId: author.id, kind, position, mimeType: 'image/png', sizeBytes: 1, width: 100, height: 80,
  }));
  const { id } = await db.post.create({ data: { authorId: author.id, caption, media: { create: files } } });
  return id;
}

describe('the look of a post for other features', () => {
  it('[005-AC10] a post has its author, text, hashtags, files, dates and numbers', async () => {
    const avatarId = await setAvatar(anna);
    const id = await newPost(anna, 'Субҳ\nдар #Душанбе', ['VIDEO', 'IMAGE']);
    const post = await db.post.findUniqueOrThrow({ where: { id }, include: { media: { orderBy: { position: 'asc' } } } });
    expect(await toPostViews(db, bobur.id, [id])).toEqual([{
      id,
      author: { id: anna.id, username: 'anna', fullName: 'Name anna', avatarUrl: `/api/media/${avatarId}` },
      caption: 'Субҳ\nдар #Душанбе',
      hashtags: ['душанбе'],
      media: post.media.map((file, i) => ({ id: file.id, kind: i === 0 ? 'VIDEO' : 'IMAGE', url: `/api/media/${file.id}`, width: 100, height: 80 })),
      createdAt: post.createdAt.toISOString(),
      editedAt: null,
      counts: { likes: 0, comments: 0, reposts: 0 },
      viewer: { liked: false, saved: false, reposted: false, canRepost: true, isOwner: false },
    }]);
  });

  it('[005-AC10] the numbers count everybody, replies too, but the marks are only of the viewer', async () => {
    const postId = await newPost(anna);
    const comment = await db.comment.create({ data: { postId, authorId: anna.id, text: 'one' } });
    await db.comment.create({ data: { postId, authorId: anna.id, text: 'reply', parentId: comment.id } });
    await db.postLike.createMany({ data: [{ postId, userId: anna.id }, { postId, userId: bobur.id }] });
    await db.savedPost.create({ data: { postId, userId: bobur.id } });
    await db.repost.create({ data: { postId, userId: bobur.id } });

    const [forBobur] = await toPostViews(db, bobur.id, [postId]);
    expect(forBobur?.counts).toEqual({ likes: 2, comments: 2, reposts: 1 });
    expect(forBobur?.viewer).toMatchObject({ liked: true, saved: true, reposted: true });
    const carim = await newUser('carim');
    const [forCarim] = await toPostViews(db, carim.id, [postId]);
    expect(forCarim?.counts).toEqual({ likes: 2, comments: 2, reposts: 1 });
    expect(forCarim?.viewer).toMatchObject({ liked: false, saved: false, reposted: false });
  });

  it('[005-AC10] the order of the list stays, a missing post is left out', async () => {
    const [first, second, third] = [await newPost(anna), await newPost(bobur), await newPost(anna)];
    const views = await toPostViews(db, anna.id, [third, 'no-such-post', first, second]);
    expect(views.map((post) => post.id)).toEqual([third, first, second]);
    expect(await toPostViews(db, anna.id, [])).toEqual([]);
  });

  it('[005-AC11] my own post and a post of a private account cannot be reposted', async () => {
    const id = await newPost(anna);
    const viewerOf = async (user: TestUser) => (await toPostViews(db, user.id, [id]))[0]?.viewer;
    expect(await viewerOf(bobur)).toMatchObject({ canRepost: true, isOwner: false });
    expect(await viewerOf(anna)).toMatchObject({ canRepost: false, isOwner: true });
    await setPrivate(anna);
    expect(await viewerOf(bobur)).toMatchObject({ canRepost: false, isOwner: false });
  });

  it('[005-AC12] the author has no private data', async () => {
    await db.user.update({ where: { id: anna.id }, data: { birthDate: new Date('2000-12-31'), phoneVisible: true } });
    const views = await toPostViews(db, bobur.id, [await newPost(anna)]);
    expect(Object.keys(views[0]!.author).sort()).toEqual(['avatarUrl', 'fullName', 'id', 'username']);
    const text = JSON.stringify(views);
    for (const secret of [anna.email, anna.phone, '2000-12-31']) expect(text).not.toContain(secret);
  });
});
