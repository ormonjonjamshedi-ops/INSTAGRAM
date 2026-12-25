// Search: people, hashtags, the posts of a hashtag, and the popular posts.
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { app, db, newUser, type TestUser } from './support/people.js';

const newPost = (author: TestUser, tags: string[] = [], createdAt?: Date) =>
  db.post.create({
    data: {
      authorId: author.id, createdAt,
      hashtags: { create: tags.map((name) => ({ hashtag: { connectOrCreate: { where: { name }, create: { name } } } })) },
    },
  });
const close = (user: TestUser) => user.put('/api/me/privacy', { isPrivate: true }).expect(200);
const accept = (follower: TestUser, target: TestUser) =>
  db.follow.create({ data: { followerId: follower.id, targetId: target.id, status: 'ACCEPTED' } });
const rename = (user: TestUser, fullName: string) => db.user.update({ where: { id: user.id }, data: { fullName } });

/** Many people without registration: it is much faster. */
const addPeople = (names: string[]) => db.user.createMany({
  data: names.map((username, i) => ({ username, fullName: 'Someone', email: `${username}@x.tj`, phone: `+7${10000000 + i}`, passwordHash: '-' })),
});

const people = async (user: TestUser, text: string) =>
  (await user.get(`/api/search/people?q=${encodeURIComponent(text)}`).expect(200)).body.items.map((one: { username: string }) => one.username);
const tags = async (user: TestUser, text: string) =>
  (await user.get(`/api/search/tags?q=${encodeURIComponent(text)}`).expect(200)).body.items;
const ids = (body: { items: { id: string }[] }) => body.items.map((post) => post.id);

let me: TestUser;
beforeEach(async () => {
  await db.user.deleteMany();
  await db.hashtag.deleteMany();
  me = await newUser('zoe');
  await rename(me, 'I');
});

describe('people', () => {
  it('[014-AC1] finds a part of the username or the name, Tajik letters too', async () => {
    await rename(await newUser('jamshed_ormon'), 'Ҷамшед Қодирӣ');
    for (const text of ['ormon', 'ORMON', 'ҷамш', 'ҶАМШ', 'қодирӣ', ' шед қ ']) expect(await people(me, text), text).toEqual(['jamshed_ormon']);
    expect(await people(me, 'фаррух')).toEqual([]);
  });

  it('[014-AC1] a letter written in two ways is the same letter', async () => {
    await rename(await newUser('sergey'), 'Сергей'.normalize('NFD'));
    expect(await people(me, 'сергей'.normalize('NFC'))).toEqual(['sergey']);
  });

  it('[014-AC2] names that start with the text come first, ten at a time, nobody twice', async () => {
    const first = Array.from({ length: 8 }, (_, i) => `ali${i}`);
    const others = Array.from({ length: 5 }, (_, i) => `a_ali${i}`);
    await addPeople([...others, ...first]);

    const one = (await me.get('/api/search/people?q=ali').expect(200)).body;
    expect(one.items).toHaveLength(10);
    const two = (await me.get(`/api/search/people?q=ali&cursor=${one.nextCursor}`).expect(200)).body;
    expect(two.nextCursor).toBeNull();
    expect([...one.items, ...two.items].map((person) => person.username)).toEqual([...first, ...others]);

    // The part can also end inside the first group.
    const three = (await me.get('/api/search/people?q=ali&limit=3').expect(200)).body;
    const four = (await me.get(`/api/search/people?q=ali&limit=6&cursor=${three.nextCursor}`).expect(200)).body;
    expect(four.items.map((person: { username: string }) => person.username)).toEqual([...first.slice(3), 'a_ali0']);
  });

  it('[014-AC3] a private account is found, only its card', async () => {
    const [closed, open] = [await newUser('person_closed'), await newUser('person_open')];
    await close(closed);
    await me.put(`/api/users/${closed.id}/follow`).expect(200);
    await me.put(`/api/users/${open.id}/follow`).expect(200);
    const { body } = await me.get('/api/search/people?q=person').expect(200);
    const card = (user: TestUser, followState: string) => ({ id: user.id, username: user.username, fullName: user.fullName, avatarUrl: null, followState });
    expect(body.items).toEqual([card(closed, 'requested'), card(open, 'following')]);
  });

  it('[014-AC4] email, phone, bio and captions find nothing', async () => {
    const anna = await newUser('anna');
    await db.user.update({ where: { id: anna.id }, data: { bio: 'painter' } });
    await db.post.create({ data: { authorId: anna.id, caption: 'sunset' } });
    for (const text of ['example.com', anna.phone, 'painter', 'sunset']) {
      expect(await people(me, text), text).toEqual([]);
      expect(await tags(me, text), text).toEqual([]);
    }
  });

  it('[014-AC5] _ % and \\ are simple characters', async () => {
    await addPeople(['a_b', 'acb']);
    expect(await people(me, 'a_b')).toEqual(['a_b']);
    for (const text of ['%', '\\', "'"]) expect(await people(me, text), text).toEqual([]);
    await newPost(me, ['a_b', 'acb']);
    expect(await tags(me, 'a_')).toEqual([{ name: 'a_b', posts: 1 }]);
    for (const text of ['%', '\\', '_']) expect(await tags(me, text), text).toEqual([]);
  });
});

describe('hashtags', () => {
  it('[014-AC6] tags start with the text, the same tag is first', async () => {
    await newPost(me, ['душанбе', 'душанбе2026', 'манДушанбе'.toLowerCase()]);
    await newPost(me, ['душанбе']);
    const found = [{ name: 'душанбе', posts: 2 }, { name: 'душанбе2026', posts: 1 }];
    expect(await tags(me, 'Душанбе')).toEqual(found);
    expect(await tags(me, '#душ')).toEqual(found);
  });

  it('[014-AC6] at most ten tags', async () => {
    await newPost(me, Array.from({ length: 12 }, (_, i) => `tag${i}`));
    expect(await tags(me, 'tag')).toHaveLength(10);
  });

  it('[014-AC7] the posts of a tag, newest first, ten at a time', async () => {
    const made: string[] = [];
    for (let day = 1; day <= 12; day += 1) made.unshift((await newPost(me, ['кӯҳ'], new Date(2026, 0, day))).id);
    await newPost(me, ['баҳр']);
    const path = `/api/search/tags/${encodeURIComponent('Кӯҳ')}/posts`;
    const one = (await me.get(path).expect(200)).body;
    const two = (await me.get(`${path}?cursor=${one.nextCursor}`).expect(200)).body;
    expect(ids(one)).toEqual(made.slice(0, 10));
    expect(ids(two)).toEqual(made.slice(10));
    expect(two.nextCursor).toBeNull();
  });

  it('[014-AC8] a stranger gets no hidden post, no number and no tag, a save does not help', async () => {
    const [author, follower] = [await newUser('author'), await newUser('follower')];
    const hidden = await newPost(author, ['сир', 'умумӣ']);
    const open = await newPost(me, ['умумӣ']);
    await me.put(`/api/posts/${hidden.id}/save`).expect(204);
    await accept(follower, author);
    await close(author);
    await me.get(`/api/posts/${hidden.id}`).expect(200); // the save still opens the post itself

    const posts = async (user: TestUser, name: string) =>
      ids((await user.get(`/api/search/tags/${encodeURIComponent(name)}/posts`).expect(200)).body);
    expect(await tags(me, 'сир')).toEqual([]);
    expect(await tags(me, 'умумӣ')).toEqual([{ name: 'умумӣ', posts: 1 }]);
    expect(await posts(me, 'сир')).toEqual([]);
    expect(await posts(me, 'умумӣ')).toEqual([open.id]);
    for (const user of [follower, author]) {
      expect(await tags(user, 'умумӣ')).toEqual([{ name: 'умумӣ', posts: 2 }]);
      expect(await posts(user, 'сир')).toEqual([hidden.id]);
    }
  });
});

describe('Explore', () => {
  const explore = async (user: TestUser) => (await user.get('/api/search/explore').expect(200)).body;

  it('[014-AC9] likes and comments together, newer first when equal', async () => {
    const [anna, day] = [await newUser('anna'), (n: number) => new Date(2026, 0, n)];
    const [old, fresh, liked, discussed] = [
      await newPost(me, [], day(1)), await newPost(me, [], day(4)), await newPost(anna, [], day(2)), await newPost(me, [], day(3)),
    ];
    await db.postLike.createMany({ data: [me, anna].map((user) => ({ userId: user.id, postId: liked.id })) });
    // One like, one comment and one reply are three.
    await db.postLike.create({ data: { userId: anna.id, postId: discussed.id } });
    const comment = await db.comment.create({ data: { postId: discussed.id, authorId: anna.id, text: 'a' } });
    await db.comment.create({ data: { postId: discussed.id, authorId: me.id, text: 'b', parentId: comment.id } });
    expect(ids(await explore(me))).toEqual([discussed.id, liked.id, fresh.id, old.id]);
  });

  it('[014-AC9] at most 30', async () => {
    await db.post.createMany({ data: Array.from({ length: 31 }, () => ({ authorId: me.id })) });
    const body = await explore(me);
    expect(body.items).toHaveLength(30);
    expect(body.nextCursor).toBeNull();
  });

  it('[014-AC10] only open accounts, also for a follower and the owner', async () => {
    const [author, follower] = [await newUser('author'), await newUser('follower')];
    const open = await newPost(me);
    await newPost(author);
    await accept(follower, author);
    await close(author);
    for (const user of [me, follower, author]) expect(ids(await explore(user))).toEqual([open.id]);
  });
});

describe('every address', () => {
  it('[014-AC14] a guest gets 401 everywhere', async () => {
    for (const path of ['people?q=a', 'tags?q=a', 'tags/a/posts', 'explore']) {
      expect((await request(app).get(`/api/search/${path}`)).status, path).toBe(401);
    }
  });

  it('[014-AC15] empty, long and wrong texts give 400', async () => {
    const long = 'a'.repeat(101);
    const wrong = ['', '?q=', '?q=%20', '?q=%00', `?q=${long}`, '?q=a&q=b'].flatMap((query) => [`people${query}`, `tags${query}`]);
    for (const path of [...wrong, 'tags?q=%23', 'people?q=a&cursor=wrong', 'people?q=a&limit=0', 'tags/%00/posts', `tags/${long}/posts`]) {
      const { status, body } = await me.get(`/api/search/${path}`);
      expect([status, body.error?.code], path).toEqual([400, 'VALIDATION_ERROR']);
    }
    await me.get(`/api/search/people?q=${'a'.repeat(100)}`).expect(200);
  });
});
