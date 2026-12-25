// Reels: which posts they are, who sees them, who has liked them.
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { app, db, newUser, type TestUser } from './support/people.js';

const day = (number: number) => new Date(Date.UTC(2026, 0, number));
type Kind = 'VIDEO' | 'IMAGE';
/** A post with these files. The bigger the day, the newer the post. */
async function newPost(author: TestUser, number: number, kinds: Kind[] = ['VIDEO']): Promise<string> {
  const media = kinds.map((kind, position) => ({
    ownerId: author.id, position, kind, mimeType: kind === 'VIDEO' ? 'video/mp4' : 'image/png', sizeBytes: 1, width: 9, height: 16,
  }));
  return (await db.post.create({ data: { authorId: author.id, createdAt: day(number), media: { create: media } } })).id;
}
const like = (user: TestUser, postId: string, number: number) =>
  db.postLike.create({ data: { userId: user.id, postId, createdAt: day(number) } });
const follow = (follower: TestUser, target: TestUser, status: 'ACCEPTED' | 'PENDING' = 'ACCEPTED') =>
  db.follow.create({ data: { followerId: follower.id, targetId: target.id, status } });
const setPrivate = (user: TestUser) => db.user.update({ where: { id: user.id }, data: { isPrivate: true } });
const idsOf = async (user: TestUser, path = '/api/reels') => {
  const { body } = await user.get(path).expect(200);
  return body.items.map((item: { id?: string; post?: { id: string } }) => item.post?.id ?? item.id);
};

let anna: TestUser;
let bobur: TestUser;
beforeEach(async () => {
  await db.user.deleteMany();
  [anna, bobur] = [await newUser('anna'), await newUser('bobur')];
});

describe('all reels', () => {
  it('[015-AC1] only posts with one video and nothing else', async () => {
    const reel = await newPost(bobur, 1);
    await newPost(bobur, 2, ['IMAGE']);
    await newPost(bobur, 3, ['VIDEO', 'VIDEO']);
    await newPost(bobur, 4, ['VIDEO', 'IMAGE']);
    await newPost(bobur, 5, []);
    expect(await idsOf(anna)).toEqual([reel]);
  });

  it('[015-AC2] new first, ten at a time, no repeats', async () => {
    const ids: string[] = [];
    for (let i = 1; i <= 12; i += 1) ids.unshift(await newPost(bobur, Math.ceil(i / 3))); // three have the same time
    const first = (await anna.get('/api/reels')).body;
    const second = (await anna.get(`/api/reels?cursor=${first.nextCursor}`)).body;
    const got = [...first.items, ...second.items].map((item) => item.post.id);
    expect(first.items).toHaveLength(10);
    expect(second.nextCursor).toBeNull();
    expect([...got].sort()).toEqual([...ids].sort());
    const dates = [...first.items, ...second.items].map((item) => item.post.createdAt);
    expect(dates).toEqual([...dates].sort().reverse());
  });

  it('[015-AC2] a private account is seen only by itself and accepted followers', async () => {
    const reel = await newPost(bobur, 1);
    await setPrivate(bobur);
    expect(await idsOf(anna)).toEqual([]);
    expect(await idsOf(bobur)).toEqual([reel]);
    const row = await follow(anna, bobur, 'PENDING');
    expect(await idsOf(anna)).toEqual([]);
    await db.follow.updateMany({ where: { followerId: row.followerId }, data: { status: 'ACCEPTED' } });
    expect(await idsOf(anna)).toEqual([reel]);
  });

  it('[015-AC17] says whether I follow the author, and gives no private data', async () => {
    await newPost(bobur, 1);
    const state = async () => (await anna.get('/api/reels')).body.items[0].followState;
    expect(await state()).toBe('none');
    await follow(anna, bobur);
    expect(await state()).toBe('following');
    const text = JSON.stringify((await anna.get('/api/reels')).body);
    for (const secret of [bobur.email, bobur.phone, 'birthDate', 'passwordHash']) expect(text).not.toContain(secret);
  });

  it('a wrong tab is an error', async () => {
    await anna.get('/api/reels?tab=wrong').expect(400);
  });
});

describe('the reels that friends have liked', () => {
  it('[015-AC3] the last like of a friend decides the place, and the friends are named', async () => {
    const [friend, other, stranger] = [await newUser('friend'), await newUser('other'), await newUser('stranger')];
    await follow(anna, friend);
    await follow(anna, other);
    const [first, second, foreign, mine] = [await newPost(bobur, 1), await newPost(bobur, 2), await newPost(bobur, 3), await newPost(bobur, 4)];
    await like(friend, second, 5);
    await like(friend, first, 6);
    await like(other, first, 7);
    await like(stranger, foreign, 8);
    await like(anna, mine, 9);
    const { items } = (await anna.get('/api/reels?tab=friends').expect(200)).body;
    expect(items.map((item: { post: { id: string } }) => item.post.id)).toEqual([first, second]);
    expect(items[0].likedBy.map((person: { username: string }) => person.username)).toEqual(['other', 'friend']);
    expect(Object.keys(items[0].likedBy[0]).sort()).toEqual(['avatarUrl', 'fullName', 'id', 'username']);
  });

  it('[015-AC3] parts have no repeats', async () => {
    const [friend, other] = [await newUser('friend'), await newUser('other')];
    await follow(anna, friend);
    await follow(anna, other);
    const ids: string[] = [];
    for (let i = 1; i <= 5; i += 1) {
      const id = await newPost(bobur, i);
      await like(friend, id, i);
      await like(other, id, 10);
      ids.push(id);
    }
    const got: string[] = [];
    let cursor = '';
    do {
      const { body } = await anna.get(`/api/reels?tab=friends&limit=2${cursor && `&cursor=${cursor}`}`);
      got.push(...body.items.map((item: { post: { id: string } }) => item.post.id));
      cursor = body.nextCursor ?? '';
    } while (cursor);
    expect(got).toHaveLength(5);
    expect([...got].sort()).toEqual([...ids].sort());
  });

  it('[015-AC3] a hidden reel is not shown, even when a friend has liked it', async () => {
    const friend = await newUser('friend');
    await follow(anna, friend);
    await like(friend, await newPost(bobur, 1), 2);
    await setPrivate(bobur);
    expect(await idsOf(anna, '/api/reels?tab=friends')).toEqual([]);
  });
});

describe('who has liked', () => {
  it('[015-AC14] the last like first, ten at a time, with the follow button', async () => {
    const reel = await newPost(bobur, 1);
    const people = [];
    for (let i = 1; i <= 11; i += 1) {
      const person = await newUser(`person${i}`);
      await like(person, reel, i);
      people.unshift(person.username);
    }
    await follow(anna, await db.user.findUniqueOrThrow({ where: { username: 'person11' } }) as never);
    const first = (await anna.get(`/api/posts/${reel}/likes`).expect(200)).body;
    const second = (await anna.get(`/api/posts/${reel}/likes?cursor=${first.nextCursor}`)).body;
    expect([...first.items, ...second.items].map((person) => person.username)).toEqual(people);
    expect(first.items[0].followState).toBe('following');
    expect(first.items[1].followState).toBe('none');
    expect(Object.keys(first.items[0]).sort()).toEqual(['avatarUrl', 'followState', 'fullName', 'id', 'username']);
  });

  it('[015-AC14] whoever cannot see the post does not get the list', async () => {
    const reel = await newPost(bobur, 1);
    await like(bobur, reel, 1);
    await setPrivate(bobur);
    await anna.get(`/api/posts/${reel}/likes`).expect(404);
    await anna.get('/api/posts/missing/likes').expect(404);
    await bobur.get(`/api/posts/${reel}/likes`).expect(200);
  });
});

describe('one reel and the tabs of a profile', () => {
  it('[015-AC20] opens by its link; hidden, missing and not a reel are the same 404', async () => {
    const [reel, photo] = [await newPost(bobur, 1), await newPost(bobur, 2, ['IMAGE'])];
    expect((await anna.get(`/api/reels/${reel}`).expect(200)).body.reel.post.id).toBe(reel);
    const missing = await anna.get('/api/reels/missing').expect(404);
    const notReel = await anna.get(`/api/reels/${photo}`).expect(404);
    await setPrivate(bobur);
    const hidden = await anna.get(`/api/reels/${reel}`).expect(404);
    expect(notReel.body).toEqual(missing.body);
    expect(hidden.body).toEqual(missing.body);
  });

  it('[015-AC21] the reels of one person, closed for strangers', async () => {
    const reel = await newPost(bobur, 1);
    await newPost(bobur, 2, ['IMAGE']);
    await newPost(anna, 3);
    expect(await idsOf(anna, '/api/users/BOBUR/reels')).toEqual([reel]);
    await setPrivate(bobur);
    await anna.get('/api/users/bobur/reels').expect(403);
    await anna.get('/api/users/nobody/reels').expect(404);
  });

  it('[015-AC22] only my own liked reels, the last like first, hidden ones are left out', async () => {
    const hiddenAuthor = await newUser('hidden');
    const [first, second, hidden, photo] = [await newPost(bobur, 1), await newPost(bobur, 2), await newPost(hiddenAuthor, 3), await newPost(bobur, 4, ['IMAGE'])];
    await like(anna, second, 5);
    await like(anna, first, 6);
    await like(anna, hidden, 7);
    await like(anna, photo, 8);
    await setPrivate(hiddenAuthor);
    expect(await idsOf(anna, '/api/me/liked-reels')).toEqual([first, second]);
    expect(await idsOf(bobur, '/api/me/liked-reels')).toEqual([]);
    await bobur.get('/api/users/anna/liked-reels').expect(404);
  });

  it('[015-AC25] a guest gets 401 everywhere', async () => {
    const reel = await newPost(bobur, 1);
    for (const path of ['/api/reels', '/api/reels?tab=friends', `/api/reels/${reel}`, `/api/posts/${reel}/likes`, '/api/users/bobur/reels', '/api/me/liked-reels']) {
      await request(app).get(path).expect(401);
    }
  });
});
