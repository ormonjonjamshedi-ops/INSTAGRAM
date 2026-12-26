import { beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { removeForgottenFiles } from '../src/modules/media/media.cleaner.js';
import { box, messages, open, send } from './support/talk.js';
import { app, db, newUser, ORIGIN, png, setAvatar, upload, uploadVideo, type TestUser } from './support/people.js';

const HOUR = 60 * 60 * 1000;
const NOBODY = '00000000-0000-4000-8000-000000000000';
let anna: TestUser;
let bobur: TestUser;

beforeEach(async () => {
  await db.user.deleteMany();
  anna = await newUser('anna');
  bobur = await newUser('bobur');
});

const newFile = async (user: TestUser) => (await upload(user, png())).body.media.id as string;

/** Publishes a story. `hoursAgo` moves it into the past. */
async function newStory(user: TestUser, hoursAgo = 0) {
  const { body } = await user.post('/api/stories', { mediaId: await newFile(user) }).expect(201);
  if (hoursAgo) await db.story.update({ where: { id: body.story.id }, data: { createdAt: new Date(Date.now() - hoursAgo * HOUR) } });
  return body.story as { id: string; media: { id: string; url: string } };
}
const follow = (who: TestUser, whom: TestUser) => who.put(`/api/users/${whom.id}/follow`).expect(200);
const close = (user: TestUser) => user.put('/api/me/privacy', { isPrivate: true }).expect(200);
const row = async (user: TestUser) => (await user.get('/api/stories').expect(200)).body.items;
const profile = async (viewer: TestUser, username: string) => (await viewer.get(`/api/users/${username}/stories`).expect(200)).body.group;
const names = (groups: { author: { username: string } }[]) => groups.map((group) => group.author.username);

/** Everything a person may try with a story, except what only the owner has. */
async function expectOpen(viewer: TestUser, story: { id: string; media: { url: string } }, isOpen: boolean) {
  await viewer.put(`/api/stories/${story.id}/view`).expect(isOpen ? 204 : 404);
  await viewer.get(story.media.url).expect(isOpen ? 200 : 404);
}

describe('publishing', () => {
  it('[012-AC1] a photo or a video becomes a story and is shown at once', async () => {
    const photo = await newFile(anna);
    const { body } = await anna.post('/api/stories', { mediaId: photo }).expect(201);
    expect(body.story).toEqual({
      id: expect.any(String), createdAt: expect.any(String), isSeen: true, isLiked: false, viewCount: 0,
      media: { id: photo, kind: 'IMAGE', url: `/api/media/${photo}`, width: 100, height: 80 },
    });
    const video = (await uploadVideo(anna)).body.media.id;
    await anna.post('/api/stories', { mediaId: video }).expect(201);
    const [mine] = await row(anna);
    expect(mine).toMatchObject({ isMe: true, hasUnseen: false, author: { username: 'anna' } });
    expect(mine.stories.map((story: { media: { kind: string } }) => story.media.kind)).toEqual(['IMAGE', 'VIDEO']);
  });

  it('[012-AC2] a wrong file is refused with the reason, wrong data too', async () => {
    expect((await upload(anna, Buffer.from('GIF89a......'))).body).toEqual({ error: { code: 'FILE_TYPE' } });
    for (const body of [{}, { mediaId: 'abc' }, { mediaId: NOBODY, authorId: bobur.id }]) {
      await anna.post('/api/stories', body).expect(400);
    }
    expect(await db.story.count()).toBe(0);
  });

  it('[012-AC4] a file of another person, of a post, of an avatar or of a story is refused', async () => {
    const inPost = await newFile(anna);
    await anna.post('/api/posts', { caption: '', mediaIds: [inPost] }).expect(201);
    const inStory = (await newStory(anna)).media.id;
    for (const mediaId of [NOBODY, await newFile(bobur), inPost, await setAvatar(anna), inStory]) {
      const { body } = await anna.post('/api/stories', { mediaId }).expect(400);
      expect(body).toEqual({ error: { code: 'VALIDATION_ERROR', fields: { mediaId: 'INVALID' } } });
    }
    expect(await db.story.count()).toBe(1);
  });

  it('[012-AC4] the file of a story cannot become an avatar or a part of a post', async () => {
    const { media } = await newStory(anna);
    await anna.put('/api/me/avatar', { mediaId: media.id }).expect(404);
    await anna.post('/api/posts', { caption: '', mediaIds: [media.id] }).expect(400);
    await anna.get(media.url).expect(200);
  });

  it('[012-AC4] one file sent twice at the same moment makes one story', async () => {
    const mediaId = await newFile(anna);
    const answers = await Promise.all([1, 2].map(() => anna.post('/api/stories', { mediaId })));
    expect(answers.map((res) => res.status).sort()).toEqual([201, 400]);
    expect(await db.story.count()).toBe(1);
  });

  it('[012-AC5] a new story keeps the old ones', async () => {
    const first = await newStory(anna, 2);
    const second = await newStory(anna);
    const [mine] = await row(anna);
    expect(mine.stories.map((story: { id: string }) => story.id)).toEqual([first.id, second.id]);
  });
});

describe('the row and the profile', () => {
  it('[012-AC6] me first, then only the people I follow who have a story', async () => {
    const [sabo, dilnoza] = [await newUser('sabo'), await newUser('dilnoza')];
    await follow(anna, bobur);
    await follow(anna, dilnoza); // she has no story
    for (const user of [bobur, sabo, anna]) await newStory(user);
    expect(names(await row(anna))).toEqual(['anna', 'bobur']);
  });

  it('[012-AC7] unseen first, then the newest', async () => {
    const people = [await newUser('sabo'), await newUser('dilnoza')];
    const [sabo, dilnoza] = people as [TestUser, TestUser];
    for (const user of [bobur, sabo, dilnoza]) await follow(anna, user);
    await newStory(sabo, 5);
    await newStory(bobur, 3);
    const newest = await newStory(dilnoza, 1);
    expect(names(await row(anna))).toEqual(['dilnoza', 'bobur', 'sabo']);
    await anna.put(`/api/stories/${newest.id}/view`).expect(204);
    const groups = await row(anna);
    expect(names(groups)).toEqual(['bobur', 'sabo', 'dilnoza']);
    expect(groups.map((group: { hasUnseen: boolean }) => group.hasUnseen)).toEqual([true, true, false]);
  });

  it('[012-AC25] an open account: a stranger sees it in the profile, not in the row', async () => {
    const story = await newStory(bobur);
    expect(await row(anna)).toEqual([]);
    expect((await profile(anna, 'BOBUR')).stories[0].id).toBe(story.id);
    await expectOpen(anna, story, true);
    await anna.get('/api/users/nobody/stories').expect(404);
  });

  it('the author has only the open data', async () => {
    await newStory(bobur);
    expect(Object.keys((await profile(anna, 'bobur')).author).sort()).toEqual(['avatarUrl', 'fullName', 'id', 'username']);
  });
});

describe('who may see', () => {
  it('[012-AC24] a private account: only accepted followers', async () => {
    await close(bobur);
    const story = await newStory(bobur);
    await expectOpen(anna, story, false);
    expect(await profile(anna, 'bobur')).toBeNull();
    await follow(anna, bobur); // the request waits
    await expectOpen(anna, story, false);
    expect(await row(anna)).toEqual([]);
    await bobur.post(`/api/me/follow-requests/${anna.id}/accept`).expect(204);
    await expectOpen(anna, story, true);
    expect(names(await row(anna))).toEqual(['bobur']);
  });

  it('[012-AC26] a closed account or an ended follow hides the story and the file at once', async () => {
    const story = await newStory(bobur);
    await expectOpen(anna, story, true);
    await close(bobur);
    await expectOpen(anna, story, false);

    await follow(anna, bobur);
    await bobur.post(`/api/me/follow-requests/${anna.id}/accept`).expect(204);
    await expectOpen(anna, story, true);
    await bobur.delete(`/api/me/followers/${anna.id}`).expect(204);
    await expectOpen(anna, story, false);
    expect(await row(anna)).toEqual([]);
  });

  it('[012-AC14] after 24 hours only the owner gets the story and its file', async () => {
    await follow(anna, bobur);
    const almost = await newStory(bobur, 23.9);
    const old = await newStory(bobur, 24.1);
    await expectOpen(anna, almost, true);
    await expectOpen(anna, old, false);
    await bobur.get(old.media.url).expect(200);
    for (const group of [(await row(anna))[0], (await row(bobur))[0], await profile(anna, 'bobur'), await profile(bobur, 'bobur')]) {
      expect(group.stories.map((story: { id: string }) => story.id)).toEqual([almost.id]);
    }
  });

  it('[012-AC27] hidden, old and deleted give the same answer', async () => {
    const old = await newStory(bobur, 25);
    const deleted = await newStory(bobur);
    await bobur.delete(`/api/stories/${deleted.id}`).expect(204);
    const hidden = await newStory(bobur);
    await close(bobur);
    const ids = [old.id, deleted.id, hidden.id, NOBODY, 'abc', '%00'];
    for (const id of ids) {
      const { body } = await anna.put(`/api/stories/${id}/view`).expect(404);
      expect(body).toEqual({ error: { code: 'NOT_FOUND' } });
    }
    // A private account looks the same with stories and without them.
    const empty = await newUser('empty');
    await close(empty);
    expect(await profile(anna, 'bobur')).toEqual(await profile(anna, 'empty'));
  });

  it('[012-AC28] a guest gets 401 everywhere', async () => {
    const { id } = await newStory(anna);
    const guest = request(app);
    await guest.get('/api/stories').expect(401);
    await guest.get('/api/users/anna/stories').expect(401);
    await guest.get('/api/me/stories/archive').expect(401);
    await guest.get(`/api/stories/${id}/viewers`).expect(401);
    await guest.post('/api/stories').set('Origin', ORIGIN).send({ mediaId: NOBODY }).expect(401);
    await guest.put(`/api/stories/${id}/view`).set('Origin', ORIGIN).expect(401);
    await guest.put(`/api/stories/${id}/like`).set('Origin', ORIGIN).expect(401);
    await guest.delete(`/api/stories/${id}/like`).set('Origin', ORIGIN).expect(401);
    await guest.delete(`/api/stories/${id}`).set('Origin', ORIGIN).expect(401);
    expect(await db.story.count()).toBe(1);
  });
});

describe('the archive', () => {
  it('[012-AC15] new first, ten at a time, only what is older than 24 hours', async () => {
    for (let i = 1; i <= 12; i += 1) await newStory(anna, 24 + i);
    await newStory(anna);
    const first = (await anna.get('/api/me/stories/archive').expect(200)).body;
    const second = (await anna.get(`/api/me/stories/archive?cursor=${first.nextCursor}`).expect(200)).body;
    expect([first.items.length, second.items.length, second.nextCursor]).toEqual([10, 2, null]);
    const dates = [...first.items, ...second.items].map((story: { createdAt: string }) => story.createdAt);
    expect(new Set(dates).size).toBe(12);
    expect(dates).toEqual([...dates].sort().reverse());
  });

  it('[012-AC16] everybody gets only the own archive', async () => {
    await newStory(anna, 30);
    expect((await bobur.get('/api/me/stories/archive').expect(200)).body).toEqual({ items: [], nextCursor: null });
  });

  it('[012-AC17] the cleaner keeps the file of a story, also in the archive', async () => {
    const story = await newStory(anna, 100);
    const forgotten = await newFile(anna);
    await db.media.updateMany({ data: { createdAt: new Date(Date.now() - 100 * HOUR) } });
    expect(await removeForgottenFiles(db)).toBe(1);
    await anna.get(`/api/media/${forgotten}`).expect(404);
    await anna.get(story.media.url).expect(200);
    expect(await db.story.count()).toBe(1);
  });
});

describe('deleting', () => {
  it.each([['active', 0], ['archived', 48]])('[012-AC18] deleting an %s story removes the file and the views', async (_name, hours) => {
    const story = await newStory(anna, hours);
    const kept = await newStory(anna);
    await db.storyView.create({ data: { storyId: story.id, userId: bobur.id } });
    await anna.delete(`/api/stories/${story.id}`).expect(204);
    await anna.get(story.media.url).expect(404);
    expect((await db.story.findMany()).map(({ id }) => id)).toEqual([kept.id]);
    expect([await db.media.count(), await db.mediaBlob.count(), await db.storyView.count()]).toEqual([1, 1, 0]);
  });

  it('[012-AC19] another person cannot delete', async () => {
    const story = await newStory(anna);
    await bobur.delete(`/api/stories/${story.id}`).expect(404);
    await anna.get(story.media.url).expect(200);
  });

  it('[012-AC20] with the account go its stories, files and views', async () => {
    const mine = await newStory(anna);
    const theirs = await newStory(bobur);
    await anna.put(`/api/stories/${theirs.id}/view`).expect(204);
    await bobur.put(`/api/stories/${mine.id}/view`).expect(204);
    await anna.delete('/api/me', { password: anna.password }).expect(204);
    expect((await db.story.findMany()).map(({ id }) => id)).toEqual([theirs.id]);
    expect([await db.media.count(), await db.storyView.count()]).toEqual([1, 0]);
  });
});

describe('viewers', () => {
  it('[012-AC21] one person counts once, the owner does not count', async () => {
    const story = await newStory(anna);
    await Promise.all([1, 2, 3].map(() => bobur.put(`/api/stories/${story.id}/view`).expect(204)));
    await anna.put(`/api/stories/${story.id}/view`).expect(204);
    expect((await row(anna))[0].stories[0].viewCount).toBe(1);
    expect((await profile(bobur, 'anna')).stories[0].isSeen).toBe(true);
  });

  it('[012-AC22] the owner sees who watched, new first, ten at a time, also in the archive', async () => {
    const story = await newStory(anna, 30);
    for (let i = 10; i < 22; i += 1) {
      const user = await db.user.create({ data: { fullName: 'V', username: `viewer${i}`, email: `v${i}@x.tj`, phone: `+9929100000${i}`, passwordHash: 'h' } });
      await db.storyView.create({ data: { storyId: story.id, userId: user.id, createdAt: new Date(Date.now() - (100 - i) * 1000) } });
    }
    const first = (await anna.get(`/api/stories/${story.id}/viewers`).expect(200)).body;
    const second = (await anna.get(`/api/stories/${story.id}/viewers?cursor=${first.nextCursor}`).expect(200)).body;
    const all = [...first.items, ...second.items].map((person: { username: string }) => person.username);
    expect(all).toEqual(Array.from({ length: 12 }, (_, i) => `viewer${21 - i}`));
    expect([first.items.length, second.nextCursor]).toEqual([10, null]);
    expect(Object.keys(first.items[0]).sort()).toEqual(['avatarUrl', 'fullName', 'hasLiked', 'id', 'username']);
    const archive = (await anna.get('/api/me/stories/archive').expect(200)).body;
    expect(archive.items[0].viewCount).toBe(12);
  });

  it('[012-AC23] others get no list and no number', async () => {
    const story = await newStory(anna);
    await bobur.put(`/api/stories/${story.id}/view`).expect(204);
    await bobur.get(`/api/stories/${story.id}/viewers`).expect(404);
    expect((await profile(bobur, 'anna')).stories[0].viewCount).toBeNull();
  });
});

describe('likes', () => {
  const like = (user: TestUser, id: string) => user.put(`/api/stories/${id}/like`);
  const viewers = async (id: string) => (await anna.get(`/api/stories/${id}/viewers`).expect(200)).body.items;

  it('[012-AC31] one like from a person, it can be taken back, the owner sees it', async () => {
    const story = await newStory(anna);
    await Promise.all([1, 2, 3].map(() => like(bobur, story.id).expect(204)));
    expect((await profile(bobur, 'anna')).stories[0]).toMatchObject({ isLiked: true, isSeen: true });
    expect(await viewers(story.id)).toMatchObject([{ username: 'bobur', hasLiked: true }]);
    await bobur.delete(`/api/stories/${story.id}/like`).expect(204);
    expect((await profile(bobur, 'anna')).stories[0].isLiked).toBe(false);
    expect(await viewers(story.id)).toMatchObject([{ username: 'bobur', hasLiked: false }]);
  });

  it('[012-AC31] not on my own story, not on a hidden, an old or a missing one', async () => {
    const story = await newStory(anna);
    await like(anna, story.id).expect(403);
    await like(bobur, (await newStory(anna, 25)).id).expect(404);
    await like(bobur, NOBODY).expect(404);
    await close(anna);
    await like(bobur, story.id).expect(404);
    await bobur.delete(`/api/stories/${story.id}/like`).expect(404);
    expect(await db.storyView.count()).toBe(0);
  });
});

describe('a story in a message', () => {
  const last = async (user: TestUser, talk: string) => (await messages(user, talk)).items[0];
  beforeEach(async () => { await db.conversation.deleteMany(); });

  it('[012-AC32] an answer shows the author the story and the text', async () => {
    const story = await newStory(anna);
    const talk = await open(bobur, anna);
    await send(bobur, talk, { storyId: story.id, text: ' nice ' }).expect(201);
    expect(await last(anna, talk)).toMatchObject({ kind: 'STORY', text: 'nice', story: { id: story.id, author: { username: 'anna' }, media: { url: story.media.url } } });
    expect((await box(anna, 'requests')).items[0].last).toMatchObject({ kind: 'STORY', text: 'nice' });
  });

  it('[012-AC33] a story is sent to another person; who may not see it does not', async () => {
    const vera = await newUser('vera');
    const story = await newStory(anna);
    const talk = await open(bobur, vera);
    await send(bobur, talk, { storyId: story.id }).expect(201);
    expect(await last(vera, talk)).toMatchObject({ kind: 'STORY', text: null, story: { id: story.id, viewCount: null } });
    await close(anna);
    expect(await last(vera, talk)).toMatchObject({ kind: 'STORY', story: null });
    await vera.get(story.media.url).expect(404);
  });

  it('[012-AC33] after 24 hours only its author sees it, a deleted one nobody', async () => {
    const story = await newStory(anna);
    const talk = await open(bobur, anna);
    await send(bobur, talk, { storyId: story.id, text: 'hi' }).expect(201);
    await db.story.update({ where: { id: story.id }, data: { createdAt: new Date(Date.now() - 25 * HOUR) } });
    expect((await last(bobur, talk)).story).toBeNull();
    expect((await last(anna, talk)).story.id).toBe(story.id);
    await anna.delete(`/api/stories/${story.id}`).expect(204);
    expect(await last(anna, talk)).toMatchObject({ kind: 'STORY', text: 'hi', story: null });
  });

  it('[012-AC33] I cannot send a story that I do not see', async () => {
    const hidden = await newStory(anna);
    const old = await newStory(anna, 25);
    await close(anna);
    const talk = await open(bobur, await newUser('vera'));
    for (const storyId of [hidden.id, old.id, NOBODY]) {
      expect((await send(bobur, talk, { storyId }).expect(400)).body.error.fields).toEqual({ storyId: 'INVALID' });
    }
    await send(bobur, talk, { storyId: hidden.id, text: '  ' }).expect(400);
    expect(await db.message.count()).toBe(0);
  });
});
