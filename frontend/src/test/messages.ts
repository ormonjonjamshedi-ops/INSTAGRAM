// Conversations and messages for the tests.
import { vi } from 'vitest';
import type { Conversation, Message } from '../features/messages/api';

let lastNumber = 0;
/** A message of the other person. Its text is "text <id>". */
export const messageOf = (id: string, changes: Partial<Message> = {}): Message => ({
  id, number: (lastNumber += 1), isMine: false, createdAt: '2026-12-24T10:00:00.000Z', kind: 'TEXT', text: `text ${id}`, file: null, post: null, story: null, ...changes,
});

/** The conversation "c1" with Bobur. */
export const chatOf = (changes: Partial<Conversation> = {}): Conversation => ({
  id: 'c1', person: { id: '2', username: 'bobur', fullName: 'Bobur Aliev', avatarUrl: '/api/media/face' },
  isRequest: false, writing: 'OPEN', isUnread: false, last: null, seenId: null, ...changes,
});

export const listOf = <T>(items: T[], nextCursor: string | null = null) => () => Response.json({ items, nextCursor });
export const noContent = () => new Response(null, { status: 204 });

/** The test browser has no IntersectionObserver. `scrollUp` acts as if the top of the list was seen. */
export function stubScroll() {
  const seen = new Set<() => void>();
  vi.stubGlobal('IntersectionObserver', class {
    call: () => void;
    constructor(answer: (entries: { isIntersecting: boolean }[]) => void) {
      this.call = () => answer([{ isIntersecting: true }]);
    }
    observe() { seen.add(this.call); }
    disconnect() { seen.delete(this.call); }
  });
  return { scrollUp: () => [...seen].forEach((call) => call()), isWatching: () => seen.size > 0 };
}
