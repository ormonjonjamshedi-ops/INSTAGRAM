// Helpers for the tests of messages.
import { randomUUID } from 'node:crypto';
import type { TestUser } from './people.js';

export const setPrivate = (user: TestUser, isPrivate = true) => user.put('/api/me/privacy', { isPrivate }).expect(200);
export const follow = (user: TestUser, target: TestUser) => user.put(`/api/users/${target.id}/follow`).expect(200);

/** Opens the conversation of two people and returns its id. */
export async function open(user: TestUser, other: TestUser): Promise<string> {
  const { body } = await user.post('/api/conversations', { userId: other.id }).expect(200);
  return body.conversation.id;
}

/** Sends a message without checking the answer. */
export const send = (user: TestUser, talkId: string, body: object) =>
  user.post(`/api/conversations/${talkId}/messages`, { id: randomUUID(), ...body });

/** Writes a text and returns the message. */
export async function write(user: TestUser, talkId: string, text = 'hi') {
  const { body } = await send(user, talkId, { text }).expect(201);
  return body.message as { id: string; number: number };
}

export async function box(user: TestUser, name: 'main' | 'requests' = 'main', query = '') {
  const { body } = await user.get(`/api/conversations?box=${name}${query}`).expect(200);
  return { ...body, ids: body.items.map((item: { id: string }) => item.id) as string[] };
}
export const counts = async (user: TestUser) => (await user.get('/api/conversations/counts').expect(200)).body;
export const see = async (user: TestUser, talkId: string) =>
  (await user.get(`/api/conversations/${talkId}`).expect(200)).body.conversation;

/** The messages of a conversation, new first. */
export async function messages(user: TestUser, talkId: string, query = '') {
  const { body } = await user.get(`/api/conversations/${talkId}/messages${query}`).expect(200);
  return { ...body, texts: body.items.map((item: { text: string | null }) => item.text) as string[] };
}
