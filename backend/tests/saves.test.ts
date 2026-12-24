// Saved posts: who may still see them after the account becomes private.
import { beforeEach, describe, expect, it } from 'vitest';
import { canReactToPost, canViewPost } from '../src/core/access.js';
import { db, newUser, png, upload, type TestUser } from './support/people.js';

/** A post with one photo. Returns the id of the post and the address of the photo. */
async function newPost(author: TestUser) {
  const { body } = await upload(author, png());
  const post = await db.post.create({ data: { authorId: author.id, media: { connect: { id: body.media.id } } } });
  return { id: post.id, photo: `/api/media/${body.media.id}` };
}
const save = (user: TestUser, postId: string) => db.savedPost.create({ data: { userId: user.id, postId } });
const setPrivate = (user: TestUser, isPrivate: boolean) => user.put('/api/me/privacy', { isPrivate }).expect(200);
const accept = (follower: TestUser, target: TestUser) =>
  db.follow.create({ data: { followerId: follower.id, targetId: target.id, status: 'ACCEPTED' } });

beforeEach(async () => {
  await db.user.deleteMany();
});

describe('an account that became private', () => {
  it('[010-AC10] a post saved before closing stays visible with its files', async () => {
    const [author, reader] = [await newUser('author'), await newUser('reader')];
    const [saved, other] = [await newPost(author), await newPost(author)];
    await save(reader, saved.id);
    await setPrivate(author, true);

    expect(await canViewPost(db, reader.id, saved.id)).toBe(true);
    await reader.get(saved.photo).expect(200);
    // The other posts of the same person are hidden.
    expect(await canViewPost(db, reader.id, other.id)).toBe(false);
    await reader.get(other.photo).expect(404);
  });

  it('[010-AC10] closing touches only the posts of this person', async () => {
    const [author, friend, reader] = [await newUser('author'), await newUser('friend'), await newUser('reader')];
    const post = await newPost(friend);
    await save(reader, post.id);
    await setPrivate(author, true);
    expect(await db.savedPost.findFirstOrThrow()).toMatchObject({ postId: post.id, keepVisible: false });
  });

  it('[010-AC11] a removed follower loses a post saved after closing', async () => {
    const [author, reader] = [await newUser('author'), await newUser('reader')];
    const post = await newPost(author);
    await setPrivate(author, true);
    await accept(reader, author);
    await save(reader, post.id);
    expect(await canViewPost(db, reader.id, post.id)).toBe(true);

    await author.delete(`/api/me/followers/${reader.id}`).expect(204);
    expect(await canViewPost(db, reader.id, post.id)).toBe(false);
    await reader.get(post.photo).expect(404);
  });

  it('[010-AC12] the last closing counts, closing a closed account changes nothing', async () => {
    const [author, reader] = [await newUser('author'), await newUser('reader')];
    const post = await newPost(author);
    await setPrivate(author, true);
    await save(reader, post.id); // saved after closing

    await setPrivate(author, true); // it is closed already
    expect(await canViewPost(db, reader.id, post.id)).toBe(false);

    await setPrivate(author, false);
    await setPrivate(author, true); // a new closing, the post was saved before it
    expect(await canViewPost(db, reader.id, post.id)).toBe(true);
  });

  it('[010-AC13] a save does not allow likes and comments', async () => {
    const [author, reader, follower] = [await newUser('author'), await newUser('reader'), await newUser('follower')];
    const post = await newPost(author);
    await save(reader, post.id);
    await accept(follower, author);
    expect(await canReactToPost(db, reader.id, post.id)).toBe(true); // the account is open

    await setPrivate(author, true);
    expect(await canViewPost(db, reader.id, post.id)).toBe(true);
    expect(await canReactToPost(db, reader.id, post.id)).toBe(false);
    expect(await canReactToPost(db, follower.id, post.id)).toBe(true);
    expect(await canReactToPost(db, author.id, post.id)).toBe(true);
    expect(await canReactToPost(db, author.id, 'no-such-post')).toBe(false);
  });

  it('[010-AC14] the save of one person gives nothing to others', async () => {
    const [author, reader, stranger] = [await newUser('author'), await newUser('reader'), await newUser('stranger')];
    const post = await newPost(author);
    await save(reader, post.id);
    await setPrivate(author, true);
    expect(await canViewPost(db, stranger.id, post.id)).toBe(false);
    await stranger.get(post.photo).expect(404);
  });
});
