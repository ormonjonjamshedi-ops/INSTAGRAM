import { beforeEach, describe, expect, it } from 'vitest';
import { toPostViews } from '../src/modules/posts/posts.service.js';
import { db, mp4, newUser, png, setAvatar, upload, uploadVideo, type TestUser } from './support/people.js';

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

/** Uploads photos for a post and returns their ids. */
async function photos(user: TestUser, count = 1): Promise<string[]> {
  const ids: string[] = [];
  for (let i = 0; i < count; i += 1) ids.push((await upload(user, png()).expect(201)).body.media.id);
  return ids;
}
const publish = (user: TestUser, mediaIds: string[], caption = '') => user.post('/api/posts', { caption, mediaIds });
const idsOf = (post: { media: { id: string }[] }) => post.media.map((file) => file.id);
/** What the database keeps: the free files must stay free after a refused post. */
const stored = async () => ({ posts: await db.post.count(), taken: await db.media.count({ where: { NOT: { postId: null } } }) });

describe('a new post', () => {
  it('[005-AC1] photos and videos together, in the order of the list', async () => {
    const [first, second] = await photos(anna, 2);
    const video = (await uploadVideo(anna, mp4()).expect(201)).body.media.id;
    const { body } = await publish(anna, [second!, video, first!], 'Салом').expect(201);
    expect(idsOf(body.post)).toEqual([second, video, first]);
    expect(body.post.media[1].kind).toBe('VIDEO');
    expect(body.post).toMatchObject({ caption: 'Салом', author: { username: 'anna' }, viewer: { isOwner: true } });
    expect((await anna.get(`/api/posts/${body.post.id}`).expect(200)).body.post).toEqual(body.post);
  });

  it('[005-AC1] one file and ten files are allowed, the text may be missing', async () => {
    expect((await publish(anna, await photos(anna)).expect(201)).body.post.caption).toBe('');
    await anna.post('/api/posts', { mediaIds: await photos(anna, 10) }).expect(201);
    expect(await stored()).toEqual({ posts: 2, taken: 11 });
  });

  it('[005-AC2] a wrong list of files makes no post and takes no file', async () => {
    const [mine, second] = await photos(anna, 2);
    const [foreign] = await photos(bobur);
    const avatar = await setAvatar(anna);
    const [used] = await photos(anna);
    await publish(anna, [used!]).expect(201);
    const before = await stored();

    const unknown = '00000000-0000-4000-8000-000000000000';
    const lists: [string, string[]][] = [
      ['TOO_SHORT', []],
      ['TOO_LONG', await photos(anna, 11)],
      ['INVALID', [mine!, second!, mine!]],
      ['INVALID', [mine!, unknown]],
      ['INVALID', [mine!, foreign!]],
      ['INVALID', [mine!, used!]],
      ['INVALID', [mine!, avatar]],
      ['INVALID', [mine!, 'not-an-id\0']],
    ];
    for (const [reason, list] of lists) {
      const res = await publish(anna, list, '#new').expect(400);
      expect(res.body.error).toEqual({ code: 'VALIDATION_ERROR', fields: { mediaIds: reason } });
    }
    expect((await anna.post('/api/posts', { caption: 'a' }).expect(400)).body.error.fields).toEqual({ mediaIds: 'REQUIRED' });
    expect(await stored()).toEqual(before);
    expect(await db.hashtag.count()).toBe(0);
    expect((await anna.get('/api/me')).body.user.avatarUrl).toBe(`/api/media/${avatar}`);
  });

  it('[005-AC2] two posts at the same moment cannot take one file', async () => {
    const [shared, a, b] = await photos(anna, 3);
    const results = await Promise.all([publish(anna, [a!, shared!]), publish(anna, [shared!, b!])]);
    expect(results.map((res) => res.status).sort()).toEqual([201, 400]);
    expect(await stored()).toEqual({ posts: 1, taken: 2 });
  });

  it('[005-AC2] a file does not become an avatar and a part of a post at the same moment', async () => {
    const [file] = await photos(anna);
    const [post, avatar] = await Promise.all([publish(anna, [file!]), anna.put('/api/me/avatar', { mediaId: file })]);
    expect([post.status === 201, avatar.status === 200].filter(Boolean)).toHaveLength(1);
  });

  it('[005-AC3] 2200 characters are allowed, one more is not, spaces around are removed', async () => {
    const [file] = await photos(anna);
    const res = await publish(anna, [file!], 'ҷ'.repeat(2201)).expect(400);
    expect(res.body.error.fields).toEqual({ caption: 'TOO_LONG' });
    expect(await stored()).toEqual({ posts: 0, taken: 0 });
    const { body } = await publish(anna, [file!], `  \n${'ҷ'.repeat(2200)} `).expect(201);
    expect(body.post.caption).toBe('ҷ'.repeat(2200));
    // A form sends a new line as two characters. In the post it is one.
    const lines = await publish(anna, await photos(anna), 'one\r\ntwo').expect(201);
    expect(lines.body.post.caption).toBe('one\ntwo');
    await publish(anna, await photos(anna), 'a\0b').expect(400);
  });

  it('[005-AC4] hashtags: letters of any language, digits and _, no doubles', async () => {
    const caption = '#Душанбе #душанбе #ғӯза_2026, #2026 (#日本) # #! #कि matn#tag';
    const { body } = await publish(anna, await photos(anna), caption).expect(201);
    const names = ['душанбе', 'ғӯза_2026', '2026', '日本', 'कि', 'tag'];
    expect(body.post.hashtags).toEqual(names);
    // The tables for the search know the same names, a second post adds no doubles.
    await publish(anna, await photos(anna), '#ДУШАНБЕ').expect(201);
    expect((await db.hashtag.findMany()).map((tag) => tag.name).sort()).toEqual([...names].sort());
    expect(await db.postHashtag.count({ where: { hashtag: { name: 'душанбе' } } })).toBe(2);
  });

  it('[005-AC4] one letter written in two ways is one hashtag', async () => {
    const { body } = await publish(anna, await photos(anna), '#\u0439 #\u0438\u0306').expect(201);
    expect(body.post.hashtags).toEqual(['\u0439']);
  });

  it('[005-AC4] a word over 100 characters stays only text', async () => {
    const caption = `#${'я'.repeat(100)} #${'ю'.repeat(101)}`;
    const { body } = await publish(anna, await photos(anna), caption).expect(201);
    expect(body.post.hashtags).toEqual(['я'.repeat(100)]);
    expect(body.post.caption).toBe(caption);
  });
});

const follow = (from: TestUser, to: TestUser, status: 'PENDING' | 'ACCEPTED') =>
  db.follow.create({ data: { followerId: from.id, targetId: to.id, status } });

describe('looking at a post', () => {
  it('[005-AC5] everybody sees a post of an open account, followers one of a private account', async () => {
    const id = await newPost(anna, 'Салом');
    const { body, headers } = await bobur.get(`/api/posts/${id}`).expect(200);
    expect(body.post).toMatchObject({ id, caption: 'Салом', author: { username: 'anna' }, viewer: { isOwner: false } });
    expect(headers['cache-control']).toBe('no-store');
    await setPrivate(anna);
    await follow(bobur, anna, 'ACCEPTED');
    await bobur.get(`/api/posts/${id}`).expect(200);
    await anna.get(`/api/posts/${id}`).expect(200);
  });

  it('[005-AC6] a hidden, a deleted and an unknown post give the same answer', async () => {
    const [hidden, deleted] = [await newPost(anna), await newPost(anna)];
    await db.post.delete({ where: { id: deleted } });
    await setPrivate(anna);
    await follow(bobur, anna, 'PENDING');
    for (const id of [hidden, deleted, 'unknown', '%00']) {
      const res = await bobur.get(`/api/posts/${id}`).expect(404);
      expect(res.body).toEqual({ error: { code: 'NOT_FOUND' } });
    }
  });
});
