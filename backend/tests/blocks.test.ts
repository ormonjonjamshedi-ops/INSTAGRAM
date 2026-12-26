// A block hides two people from each other everywhere, and the blocked one is not told.
import { randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it } from 'vitest';
import { app, db, mp4, newUser, png, setAvatar, upload, uploadVideo, type TestUser } from './support/people.js';
import { box, counts, follow, messages, open, send, setPrivate, write } from './support/talk.js';
import request from 'supertest';

let anna: TestUser; // she blocks
let bobur: TestUser; // he is blocked
let vera: TestUser; // she is a friend of both
beforeEach(async () => {
  await db.conversation.deleteMany();
  await db.user.deleteMany();
  [anna, bobur, vera] = [await newUser('anna'), await newUser('bobur'), await newUser('vera')];
});

const block = (user: TestUser, target: TestUser) => user.put(`/api/users/${target.id}/block`).expect(204);
const unblock = (user: TestUser, target: TestUser) => user.delete(`/api/users/${target.id}/block`).expect(204);
const items = async (user: TestUser, path: string) => (await user.get(path).expect(200)).body.items;

async function newPost(author: TestUser, caption = '', isVideo = false) {
  const { body: file } = await (isVideo ? uploadVideo(author, mp4()) : upload(author, png()));
  const { body } = await author.post('/api/posts', { caption, mediaIds: [file.media.id] }).expect(201);
  return { id: body.post.id as string, file: file.media.url as string };
}
const comment = async (user: TestUser, postId: string, text: string, parentId?: string) =>
  (await user.post(`/api/posts/${postId}/comments`, { text, ...(parentId && { parentId }) }).expect(201)).body.comment.id as string;

/** Anna blocks Bobur. The rules work in both directions, so many tests check both. */
const bothWays = () => [[anna, bobur], [bobur, anna]] as const;

describe('blocking', () => {
  it('[017-AC1] follows and requests of both people end', async () => {
    await follow(bobur, anna);
    await setPrivate(bobur);
    await follow(anna, bobur); // a request
    await block(anna, bobur);
    expect(await db.follow.count()).toBe(0);
    expect((await vera.get('/api/users/anna')).body.profile.counts.followers).toBe(0);
  });

  it('[017-AC2] [017-AC9] for the blocked person every page of the profile is the same as a missing one', async () => {
    await newPost(anna);
    await block(anna, bobur);
    for (const end of ['', '/posts', '/reels', '/reposts', '/followers', '/following', '/stories']) {
      const [hidden, missing] = [await bobur.get(`/api/users/anna${end}`), await bobur.get(`/api/users/nobody${end}`)];
      expect([hidden.status, hidden.body], end).toEqual([404, missing.body]);
    }
  });

  it('[017-AC2] a private account does not tell that it exists', async () => {
    await setPrivate(anna);
    await block(anna, bobur);
    await bobur.get('/api/users/anna/posts').expect(404);
  });

  it('[017-AC3] the blocker sees only the photo and the names', async () => {
    await setAvatar(bobur);
    await bobur.patch('/api/me', { bio: 'secret', phoneVisible: true }).expect(200);
    await newPost(bobur);
    await block(anna, bobur);
    const { profile } = (await anna.get('/api/users/bobur').expect(200)).body;
    expect(profile).toEqual({
      id: bobur.id, username: 'bobur', fullName: 'Name bobur', avatarUrl: expect.stringContaining('/api/media/'),
      bio: '', phone: null, isPrivate: false, isSeller: false, counts: { posts: 0, followers: 0, following: 0 },
      isMe: false, followState: 'none', canViewContent: false, isBlocked: true,
    });
    await anna.get(profile.avatarUrl).expect(200);
    await anna.get('/api/users/bobur/posts').expect(404);
    expect((await anna.get('/api/users/vera')).body.profile.isBlocked).toBe(false);
  });

  it('[017-AC9] the photo of the blocker is closed too, and nothing tells about the block', async () => {
    const avatar = await setAvatar(anna);
    await bobur.get(`/api/media/${avatar}`).expect(200);
    await block(anna, bobur);
    await bobur.get(`/api/media/${avatar}`).expect(404);
    await vera.get(`/api/media/${avatar}`).expect(200);
    const back = await bobur.put(`/api/users/${anna.id}/block`);
    expect([back.status, back.body]).toEqual([404, { error: { code: 'NOT_FOUND' } }]);
    expect(await items(bobur, '/api/me/blocked')).toEqual([]);
    expect(JSON.stringify((await bobur.get('/api/me')).body).toLowerCase()).not.toContain('block');
  });

  it('[017-AC10] unblocking shows everything again, but the follow does not come back', async () => {
    await follow(bobur, anna);
    const post = await newPost(anna, 'hi');
    await block(anna, bobur);
    await unblock(anna, bobur);
    const { profile } = (await bobur.get('/api/users/anna').expect(200)).body;
    expect(profile).toMatchObject({ followState: 'none', canViewContent: true, isBlocked: false });
    await bobur.get(`/api/posts/${post.id}`).expect(200);
    await follow(bobur, anna);
  });

  it('[017-AC10] nobody can take away the block of another person', async () => {
    await block(anna, bobur);
    await unblock(bobur, anna);
    await bobur.get('/api/users/anna').expect(404);
  });

  it('[017-AC11] the list has only the people I have blocked, new first, ten at a time', async () => {
    const people = await Promise.all(Array.from({ length: 11 }, (_, i) => db.user.create({
      data: { fullName: 'P', username: `p${i}`, email: `p${i}@x.tj`, phone: `+99291000000${i}`, passwordHash: 'h' },
    })));
    await db.block.createMany({ data: people.map((person, i) => ({ blockerId: anna.id, blockedId: person.id, createdAt: new Date(Date.UTC(2026, 0, 1 + Math.ceil(i / 3))) })) });
    await block(bobur, vera);
    const first = (await anna.get('/api/me/blocked').expect(200)).body;
    const second = (await anna.get(`/api/me/blocked?cursor=${first.nextCursor}`).expect(200)).body;
    const names = [...first.items, ...second.items].map((person) => person.username);
    expect(first.items).toHaveLength(10);
    expect(second.nextCursor).toBeNull();
    expect([...names].sort()).toEqual(people.map((person) => person.username).sort());
    expect(names[0]).toBe('p10');
    expect(Object.keys(first.items[0]).sort()).toEqual(['avatarUrl', 'fullName', 'id', 'username']);
  });

  it('[017-AC12] myself, a missing person and a second block', async () => {
    expect((await anna.put(`/api/users/${anna.id}/block`).expect(400)).body.error.code).toBe('CANNOT_BLOCK_SELF');
    await anna.put(`/api/users/${randomUUID()}/block`).expect(404);
    await anna.put('/api/users/%00/block').expect(404);
    await Promise.all([block(anna, bobur), block(anna, bobur)]);
    expect(await db.block.count()).toBe(1);
    await unblock(anna, bobur);
    await unblock(anna, bobur);
  });

  it('[017-AC12] a guest gets 401', async () => {
    for (const [method, path] of [['put', '/api/users/x/block'], ['delete', '/api/users/x/block'], ['get', '/api/me/blocked']] as const) {
      await request(app)[method](path).set('Origin', 'http://localhost:5173').expect(401);
    }
  });
});

describe('posts, stories and people', () => {
  it('[017-AC4] posts leave the feed, search, Explore, reels, saves and the reposts of others', async () => {
    const posts = { [anna.id]: await newPost(anna, 'x #lahza', true), [bobur.id]: await newPost(bobur, 'x #lahza', true) };
    for (const [me, other] of bothWays()) {
      await follow(me, other);
      await follow(me, vera);
      await me.put(`/api/posts/${posts[other.id]!.id}/save`).expect(204);
      await vera.put(`/api/posts/${posts[other.id]!.id}/repost`).expect(204);
      await vera.put(`/api/posts/${posts[other.id]!.id}/like`).expect(204);
    }
    const lists = ['/api/feed', '/api/search/explore', '/api/search/tags/lahza/posts', '/api/reels', '/api/reels?tab=friends', '/api/me/saved', '/api/users/vera/reposts'];
    const has = async (user: TestUser, path: string, id: string) => JSON.stringify(await items(user, path)).includes(id);
    for (const path of lists) expect(await has(bobur, path, posts[anna.id]!.id), path).toBe(true); // the test itself is right

    await block(anna, bobur);
    for (const [me, other] of bothWays()) {
      for (const path of lists) expect(await has(me, path, posts[other.id]!.id), path).toBe(false);
      const { id, file } = posts[other.id]!;
      for (const path of [`/api/posts/${id}`, `/api/reels/${id}`, `/api/posts/${id}/comments`, `/api/posts/${id}/likes`, file]) {
        await me.get(path).expect(404);
      }
      expect(await items(me, '/api/search/tags?q=lahza')).toEqual([{ name: 'lahza', posts: 1 }]);
    }
    for (const path of ['/api/feed', '/api/users/vera/reposts']) expect(await has(vera, path, posts[anna.id]!.id), path).toBe(true);

    await unblock(anna, bobur);
    expect(await has(bobur, '/api/me/saved', posts[anna.id]!.id)).toBe(true);
  });

  it('[017-AC4] stories and their files are hidden', async () => {
    const { body: file } = await upload(anna, png());
    const { body } = await anna.post('/api/stories', { mediaId: file.media.id }).expect(201);
    await follow(bobur, anna);
    await block(anna, bobur);
    expect(JSON.stringify((await bobur.get('/api/stories')).body)).not.toContain(body.story.id);
    await bobur.get(file.media.url).expect(404);
    await bobur.put(`/api/stories/${body.story.id}/view`).expect(404);
  });

  it('[017-AC4] a shared post of the other person is empty in a message', async () => {
    const post = await newPost(anna);
    const talk = await open(vera, bobur);
    await send(vera, talk, { postId: post.id }).expect(201);
    await block(anna, bobur);
    expect((await messages(bobur, talk)).items[0].post).toBeNull();
    expect((await messages(vera, talk)).items[0].post.id).toBe(post.id);
  });

  it('[017-AC5] search, suggestions, followers, likes and story viewers do not show the person', async () => {
    const post = await newPost(vera);
    const { body: file } = await upload(vera, png());
    const { body: { story } } = await vera.post('/api/stories', { mediaId: file.media.id }).expect(201);
    for (const user of [anna, bobur]) {
      await follow(user, vera);
      await follow(vera, user);
      await user.put(`/api/posts/${post.id}/like`).expect(204);
      await user.put(`/api/stories/${story.id}/view`).expect(204);
    }
    await block(anna, bobur);
    for (const [me, other] of bothWays()) {
      for (const path of [`/api/search/people?q=${other.username}`, '/api/users/suggestions', '/api/users/vera/followers', '/api/users/vera/following', `/api/posts/${post.id}/likes`]) {
        expect(JSON.stringify(await items(me, path)), path).not.toContain(other.id);
      }
      expect(await items(vera, `/api/search/people?q=${other.username}`)).toHaveLength(1);
    }
    await block(vera, bobur);
    expect((await items(vera, `/api/stories/${story.id}/viewers`)).map((person: { id: string }) => person.id)).toEqual([anna.id]);
    expect((await vera.get('/api/users/vera/stories')).body.group.stories[0].viewCount).toBe(1);
  });
});

describe('comments', () => {
  it('[017-AC6] comments and replies are hidden from both, the numbers agree, others see everything', async () => {
    const post = await newPost(vera);
    const byAnna = await comment(anna, post.id, 'from anna');
    const byBobur = await comment(bobur, post.id, 'from bobur');
    await comment(bobur, post.id, 'bobur answers anna', byAnna);
    await comment(vera, post.id, 'vera answers bobur', byBobur);
    const byVera = await comment(vera, post.id, 'from vera');
    await comment(anna, post.id, 'anna answers vera', byVera);
    await comment(bobur, post.id, 'bobur answers vera', byVera);
    await block(anna, bobur);

    const look = async (user: TestUser) => {
      const main = await items(user, `/api/posts/${post.id}/comments`);
      const replies = [];
      for (const { id, counts: { replies: number } } of main) {
        const list = await items(user, `/api/comments/${id}/replies`);
        expect(list).toHaveLength(number);
        replies.push(...list);
      }
      const total = (await user.get(`/api/posts/${post.id}`)).body.post.counts.comments;
      const texts = [...main, ...replies].map((one: { text: string }) => one.text);
      expect(texts).toHaveLength(total);
      return texts.sort();
    };
    expect(await look(anna)).toEqual(['anna answers vera', 'from anna', 'from vera']);
    expect(await look(bobur)).toEqual(['bobur answers vera', 'from bobur', 'from vera', 'vera answers bobur']);
    expect(await look(vera)).toHaveLength(7);
    expect(await db.comment.count()).toBe(7);

    await unblock(anna, bobur);
    expect(await look(anna)).toHaveLength(7); // [017-AC10]
  });

  it('[017-AC8] nobody answers, likes or reads the replies of a hidden comment, but my own one I may delete', async () => {
    const post = await newPost(vera);
    const ids = { [anna.id]: await comment(anna, post.id, 'a'), [bobur.id]: await comment(bobur, post.id, 'b') };
    const mine = await comment(bobur, post.id, 'reply', ids[anna.id]);
    await block(anna, bobur);
    for (const [me, other] of bothWays()) {
      await me.post(`/api/posts/${post.id}/comments`, { text: 'x', parentId: ids[other.id] }).expect(404);
      await me.put(`/api/comments/${ids[other.id]}/like`).expect(404);
      await me.get(`/api/comments/${ids[other.id]}/replies`).expect(404);
      await me.delete(`/api/comments/${ids[other.id]}`).expect(404);
    }
    await bobur.delete(`/api/comments/${mine}`).expect(204);
  });
});

describe('actions and messages', () => {
  it('[017-AC8] follow, like, comment, repost, save and writing are refused in both directions', async () => {
    const posts = { [anna.id]: await newPost(anna), [bobur.id]: await newPost(bobur) };
    await block(anna, bobur);
    for (const [me, other] of bothWays()) {
      const { id } = posts[other.id]!;
      await me.put(`/api/users/${other.id}/follow`).expect(404);
      await me.post('/api/conversations', { userId: other.id }).expect(404);
      await me.put(`/api/posts/${id}/like`).expect(404);
      await me.put(`/api/posts/${id}/repost`).expect(404);
      await me.put(`/api/posts/${id}/save`).expect(404);
      await me.post(`/api/posts/${id}/comments`, { text: 'x' }).expect(404);
    }
    expect([await db.follow.count(), await db.conversation.count(), await db.postLike.count(), await db.comment.count()]).toEqual([0, 0, 0, 0]);
  });

  it('[017-AC8] a post that I see through a repost of a friend cannot be liked after the block', async () => {
    const post = await newPost(anna);
    await vera.put(`/api/posts/${post.id}/repost`).expect(204);
    await block(anna, bobur);
    await bobur.put(`/api/posts/${post.id}/like`).expect(404);
  });

  it('[017-AC8] a follow and a block at the same moment leave no follow', async () => {
    for (let i = 0; i < 8; i += 1) {
      await Promise.all([bobur.put(`/api/users/${anna.id}/follow`), anna.put(`/api/users/${bobur.id}/follow`), block(anna, bobur)]);
      expect(await db.follow.count()).toBe(0);
      await unblock(anna, bobur);
    }
  });

  it('[017-AC8] a message and a block at the same moment do not block each other forever', async () => {
    const talk = await open(bobur, anna);
    await write(bobur, talk);
    for (let i = 0; i < 5; i += 1) {
      const [sent] = await Promise.all([send(bobur, talk, { text: `n${i}` }), block(anna, bobur)]);
      expect([201, 404]).toContain(sent.status);
      await send(bobur, talk, { text: 'late' }).expect(404);
      await unblock(anna, bobur);
    }
    expect(await db.message.count({ where: { text: 'late' } })).toBe(0);
  });

  it('[017-AC7] the conversation is gone for both and comes back after unblocking', async () => {
    const talk = await open(bobur, anna);
    await follow(anna, bobur);
    const { id, number } = await write(bobur, talk, 'hello');
    const { body: file } = await upload(bobur, png());
    await send(bobur, talk, { mediaId: file.media.id }).expect(201);
    expect(await counts(anna)).toEqual({ unread: 1, requests: 0 });

    await block(anna, bobur);
    for (const me of [anna, bobur]) {
      expect((await box(me)).ids).toEqual([]);
      expect(await counts(me)).toEqual({ unread: 0, requests: 0 });
      await me.get(`/api/conversations/${talk}`).expect(404);
      await me.get(`/api/conversations/${talk}/messages`).expect(404);
      await send(me, talk, { text: 'x' }).expect(404);
      await me.put(`/api/conversations/${talk}/read`, { number }).expect(404);
      await me.post(`/api/conversations/${talk}/accept`).expect(404);
      await me.post(`/api/conversations/${talk}/decline`).expect(404);
      await me.delete(`/api/messages/${id}`).expect(404);
    }
    await anna.get(file.media.url).expect(404);

    await unblock(anna, bobur); // [017-AC10]
    expect((await box(anna)).ids).toEqual([talk]);
    expect((await messages(anna, talk)).texts).toEqual([null, 'hello']);
    await write(bobur, talk, 'again');
  });

  it('[017-AC7] a request is hidden too', async () => {
    await write(bobur, await open(bobur, anna));
    expect(await counts(anna)).toEqual({ unread: 0, requests: 1 });
    await block(anna, bobur);
    expect(await counts(anna)).toEqual({ unread: 0, requests: 0 });
    expect((await box(anna, 'requests')).ids).toEqual([]);
  });
});
