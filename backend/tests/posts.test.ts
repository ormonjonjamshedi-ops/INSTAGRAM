import { beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { toPostViews } from '../src/modules/posts/posts.service.js';
import { app, db, mp4, newUser, ORIGIN, png, setAvatar, upload, uploadVideo, type TestUser } from './support/people.js';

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

/** Bobur likes, saves, reposts and comments a post. */
async function touch(postId: string) {
  const row = { postId, userId: bobur.id };
  await db.postLike.create({ data: row });
  await db.savedPost.create({ data: row });
  await db.repost.create({ data: row });
  await db.comment.create({ data: { postId, authorId: bobur.id, text: 'nice' } });
}

describe('editing a post', () => {
  it('[005-AC24] text, hashtags and files change together, dropped files are removed, the rest stays', async () => {
    const [a, b, c] = await photos(anna, 3);
    const { post } = (await publish(anna, [a!, b!, c!], 'old #one #two').expect(201)).body;
    await touch(post.id);
    const [added] = await photos(anna);

    const res = await anna.patch(`/api/posts/${post.id}`, { caption: ' new #two #three ', mediaIds: [c, added, a] }).expect(200);
    expect(idsOf(res.body.post)).toEqual([c, added, a]);
    expect(res.body.post).toMatchObject({
      id: post.id, caption: 'new #two #three', hashtags: ['two', 'three'], createdAt: post.createdAt,
      counts: { likes: 1, comments: 1, reposts: 1 },
    });
    expect(Date.parse(res.body.post.editedAt)).toBeGreaterThanOrEqual(Date.parse(post.createdAt));
    expect(await db.media.findUnique({ where: { id: b } })).toBeNull();
    expect(await db.mediaBlob.count()).toBe(3);
    expect(await db.savedPost.count()).toBe(1);
    const tags = await db.postHashtag.findMany({ include: { hashtag: true } });
    expect(tags.map((tag) => tag.hashtag.name).sort()).toEqual(['three', 'two']);
  });

  it('[005-AC24] a field that was not sent stays', async () => {
    const files = await photos(anna, 2);
    const { post } = (await publish(anna, files, 'text #tag').expect(201)).body;
    const onlyFiles = await anna.patch(`/api/posts/${post.id}`, { mediaIds: [...files].reverse() }).expect(200);
    expect(onlyFiles.body.post).toMatchObject({ caption: 'text #tag', hashtags: ['tag'] });
    expect(await db.postHashtag.count()).toBe(1);
    const onlyText = await anna.patch(`/api/posts/${post.id}`, { caption: '' }).expect(200);
    expect(onlyText.body.post.caption).toBe('');
    expect(idsOf(onlyText.body.post)).toEqual([...files].reverse());
    expect(await db.postHashtag.count()).toBe(0);
  });

  it('[005-AC25] a wrong change changes nothing', async () => {
    const avatar = await setAvatar(anna);
    const [mine] = await photos(anna);
    const { post } = (await publish(anna, [mine!], 'old #tag').expect(201)).body;
    const [used] = await photos(anna);
    await publish(anna, [used!]).expect(201);
    const [foreign] = await photos(bobur);
    const [free] = await photos(anna);

    const changes = [
      { mediaIds: [] }, { mediaIds: [mine, ...await photos(anna, 10)] }, { mediaIds: [mine, mine] },
      { mediaIds: [free, foreign] }, { mediaIds: [free, used] }, { mediaIds: [free, avatar] },
      { mediaIds: [free], caption: 'a'.repeat(2201) }, { caption: 'ok', authorId: bobur.id },
    ];
    for (const change of changes) await anna.patch(`/api/posts/${post.id}`, { caption: 'new #other', ...change }).expect(400);
    expect((await anna.get(`/api/posts/${post.id}`)).body.post).toEqual(post);
    expect((await db.media.findUnique({ where: { id: free } }))?.postId).toBeNull();
    expect(await db.hashtag.count({ where: { name: 'other' } })).toBe(0);
  });
});

describe('deleting a post', () => {
  it('[005-AC16] the post goes with its files, comments, likes, saves and reposts', async () => {
    const { post } = (await publish(anna, await photos(anna, 2), '#tag').expect(201)).body;
    const other = (await publish(anna, await photos(anna)).expect(201)).body.post;
    await touch(post.id);
    await anna.delete(`/api/posts/${post.id}`).expect(204);
    await anna.get(`/api/posts/${post.id}`).expect(404);
    await anna.delete(`/api/posts/${post.id}`).expect(404);
    const left = [db.postLike, db.savedPost, db.repost, db.comment, db.postHashtag].map((table) => (table as typeof db.comment).count());
    expect(await Promise.all(left)).toEqual([0, 0, 0, 0, 0]);
    expect((await db.media.findMany()).map((file) => file.id)).toEqual(idsOf(other));
    expect(await db.mediaBlob.count()).toBe(1);
  });

  it('[005-AC17] only the owner may edit and delete', async () => {
    const { post } = (await publish(anna, await photos(anna), 'mine').expect(201)).body;
    const tryBoth = async () => [
      (await bobur.patch(`/api/posts/${post.id}`, { caption: 'stolen' })).status,
      (await bobur.delete(`/api/posts/${post.id}`)).status,
    ];
    expect(await tryBoth()).toEqual([403, 403]);
    // A post that Bobur does not see gives the same answer as a missing one.
    await setPrivate(anna);
    expect(await tryBoth()).toEqual([404, 404]);
    expect((await anna.get(`/api/posts/${post.id}`)).body.post).toEqual(post);
  });
});

describe('the posts of a person', () => {
  const list = (user: TestUser, query = '', username = 'anna') => user.get(`/api/users/${username}/posts${query}`);

  it('[005-AC13] new first, ten at a time, every post once', async () => {
    const ids: string[] = [];
    for (let i = 0; i < 12; i += 1) {
      const id = await newPost(anna, String(i));
      // The first five are of the same moment: they must not be lost between two pages.
      await db.post.update({ where: { id }, data: { createdAt: new Date(Date.UTC(2026, 0, Math.max(i, 4))) } });
      ids.push(id);
    }
    await newPost(bobur);

    const first = (await list(bobur).expect(200)).body;
    expect(first.items).toHaveLength(10);
    expect(first.items[0]).toEqual((await bobur.get(`/api/posts/${ids[11]}`)).body.post);
    const second = (await list(bobur, `?cursor=${first.nextCursor}`).expect(200)).body;
    expect(second.nextCursor).toBeNull();
    const seen = [...first.items, ...second.items].map((post: { id: string }) => post.id);
    expect(seen.slice(0, 7)).toEqual(ids.slice(5).reverse());
    expect([...seen].sort()).toEqual([...ids].sort());
  });

  it('[005-AC13] limit, a wrong address, a person without posts', async () => {
    await newPost(anna);
    await newPost(anna);
    expect((await list(bobur, '?limit=1', 'ANNA').expect(200)).body.items).toHaveLength(1);
    for (const query of ['?limit=0', '?limit=11', '?cursor=abc']) await list(bobur, query).expect(400);
    for (const name of ['nobody', '%00']) await list(bobur, '', name).expect(404);
    expect((await list(anna, '', 'bobur').expect(200)).body).toEqual({ items: [], nextCursor: null });
  });

  it('[005-AC14] a stranger gets no posts of a private account', async () => {
    await newPost(anna, 'secret');
    await setPrivate(anna);
    const refused = await list(bobur).expect(403);
    expect(refused.body).toEqual({ error: { code: 'PRIVATE_ACCOUNT' } });
    await follow(bobur, anna, 'PENDING');
    await list(bobur).expect(403);
    await db.follow.updateMany({ data: { status: 'ACCEPTED' } });
    expect((await list(bobur).expect(200)).body.items).toHaveLength(1);
    expect((await list(anna).expect(200)).body.items).toHaveLength(1);
  });
});

it('[005-AC27] a guest gets 401 everywhere', async () => {
  const id = await newPost(anna);
  const guest = request(app);
  const answers = await Promise.all([
    guest.post('/api/posts').set('Origin', ORIGIN).send({ mediaIds: [] }),
    guest.get(`/api/posts/${id}`),
    guest.patch(`/api/posts/${id}`).set('Origin', ORIGIN).send({ caption: 'x' }),
    guest.delete(`/api/posts/${id}`).set('Origin', ORIGIN),
    guest.get('/api/users/anna/posts'),
  ]);
  for (const res of answers) {
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: { code: 'UNAUTHENTICATED' } });
  }
  expect(await db.post.count()).toBe(1);
});
