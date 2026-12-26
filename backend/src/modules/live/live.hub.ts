// Who is connected right now. Everything is kept in the memory of this one server (docs/adr/0005).
import { randomBytes } from 'node:crypto';

const TICKET_LIFE = 60 * 1000; // 60 seconds

/** A session of a user. `tokenHash` tells one browser from another. */
export type Owner = { userId: string; tokenHash: string };

/** The part of a socket that we need here. */
type Line = { send(text: string): void; terminate(): void };

const tickets = new Map<string, Owner & { expiresAt: number }>();
const lines = new Map<Line, Owner>();

/** A ticket opens one connection. The cookie cannot do it: it belongs to the address of the site, not of the server. */
export function createTicket(owner: Owner): string {
  const now = Date.now();
  for (const [old, { expiresAt }] of tickets) {
    if (expiresAt <= now) tickets.delete(old);
  }
  const ticket = randomBytes(32).toString('base64url');
  tickets.set(ticket, { ...owner, expiresAt: now + TICKET_LIFE });
  return ticket;
}

/** Gives the owner of the ticket. The ticket does not work a second time. */
export function takeTicket(ticket: string): Owner | undefined {
  const found = tickets.get(ticket);
  tickets.delete(ticket);
  return found && found.expiresAt > Date.now() ? { userId: found.userId, tokenHash: found.tokenHash } : undefined;
}

export const addLine = (line: Line, owner: Owner) => void lines.set(line, owner);
export const removeLine = (line: Line) => void lines.delete(line);

/** Tells these people that something has changed in the conversation. The site then asks the server what it is. */
export function tellChanged(conversationId: string, userIds: string[]): void {
  tell(userIds, { type: 'changed', conversationId });
}

/** Tells them that a call in this conversation has begun, changed or ended. */
export function tellCall(conversationId: string, userIds: string[]): void {
  tell(userIds, { type: 'call', conversationId });
}

/** Tells these people that `userId` is writing in the conversation right now. */
export function tellTyping(conversationId: string, userId: string, readers: string[]): void {
  tell(readers, { type: 'typing', conversationId, userId });
}

/** Never put a name or the text of a message into a signal. */
function tell(userIds: string[], signal: object): void {
  const text = JSON.stringify(signal);
  for (const [line, { userId }] of lines) {
    if (userIds.includes(userId)) line.send(text);
  }
}

/** Closes the connections of the sessions that have ended. */
export function closeLines(hasEnded: (owner: Owner) => boolean): void {
  for (const [line, owner] of lines) {
    if (hasEnded(owner)) line.terminate();
  }
}
