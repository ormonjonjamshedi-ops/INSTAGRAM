// Calls: who may call and enter, and when a call ends.
// The rights come from the same place as the rights to write (core/access).
import { randomUUID } from 'node:crypto';
import { notBlocked, openTalks } from '../../core/access.js';
import { AppError } from '../../core/errors.js';
import { mediaUrl } from '../../core/media-url.js';
import type { PrismaClient } from '../../generated/prisma/client.js';
import { personFields, toPerson, type Person } from '../conversations/messages.service.js';
import { tellCall, tellChanged } from '../live/live.hub.js';
import { MAX_PEOPLE, type CallRooms } from './call-rooms.js';
import { createStore, type Call } from './calls.store.js';

const RING_TIME = 30_000;
const LOST_TIME = 30_000; // without a connection for so long means that he has left
const WAY_TIME = 60_000; // the token lives so long, then the place is free again

export type CallView = {
  id: string;
  conversationId: string;
  kind: Call['kind'];
  title: string; // the name of the group or of the other person
  photoUrl: string | null;
  isGroup: boolean;
  isRinging: boolean; // show me the window "somebody is calling"
  isIn: boolean;
  isAnswered: boolean;
  startedAt: string; // when the talk began; before the answer, when the ringing began
  people: (Person & { identity: string })[];
};
type Entrance = { call: CallView; url: string; token: string };
type Me = { id: string; tokenHash: string };

export type Calls = ReturnType<typeof createCalls>;

export function createCalls(db: PrismaClient, rooms: CallRooms) {
  const store = createStore();

  /** The calls I may see, also the one I am in. */
  async function list(myId: string): Promise<CallView[]> {
    const calls = store.all();
    if (calls.length === 0) return [];
    const mine = await db.conversationMember.findMany({
      where: { userId: myId, state: 'MAIN', conversationId: { in: calls.map((call) => call.conversationId) }, conversation: openTalks(myId) },
      select: { conversationId: true },
    });
    const views = await Promise.all(calls
      .filter((call) => mine.some((member) => member.conversationId === call.conversationId))
      .map(async (call) => (await isHidden(call, myId) ? [] : [await toView(call, myId)])));
    return views.flat();
  }

  async function toView(call: Call, myId: string): Promise<CallView> {
    const talk = await db.conversation.findUnique({
      where: { id: call.conversationId },
      select: { name: true, photoId: true, members: { where: { userId: { not: myId } }, take: 1, select: { user: { select: personFields } } } },
    });
    const users = await db.user.findMany({ where: { id: { in: [...call.guests.keys()] } }, select: personFields });
    const other = talk?.members[0]?.user;
    const isIn = call.guests.has(myId);
    return {
      id: call.id, conversationId: call.conversationId, kind: call.kind, isGroup: call.isGroup, isIn,
      title: (call.isGroup ? talk?.name : other?.fullName) ?? '',
      photoUrl: mediaUrl((call.isGroup ? talk?.photoId : other?.avatarId) ?? null),
      isRinging: !store.ofPerson(myId) && !call.declined.has(myId) && Date.now() < call.startedAt + RING_TIME && (call.isGroup || !call.answeredAt),
      isAnswered: call.answeredAt !== null,
      startedAt: new Date(call.answeredAt ?? call.startedAt).toISOString(),
      // In the order they came.
      people: [...call.guests].flatMap(([userId, { identity }]) => {
        const user = users.find((one) => one.id === userId);
        return user ? [{ ...toPerson(user), identity }] : [];
      }),
    };
  }

  /** Is there a block between me and somebody in this call? */
  async function isHidden(call: Call, myId: string): Promise<boolean> {
    const others = [...call.guests.keys()].filter((userId) => userId !== myId);
    return (await db.user.count({ where: { AND: [{ id: { in: others } }, notBlocked(myId)] } })) < others.length;
  }

  /** A stranger gets 404. In a talk of two people both must have accepted it. */
  async function checkTalk(myId: string, conversationId: string) {
    const talk = await db.conversation.findFirst({
      where: { AND: [{ id: conversationId, members: { some: { userId: myId } } }, openTalks(myId)] },
      select: { isGroup: true, members: { select: { userId: true, state: true } } },
    });
    if (!talk) throw new AppError(404, 'NOT_FOUND');
    if (!talk.isGroup && (talk.members.length < 2 || talk.members.some((member) => member.state !== 'MAIN'))) {
      throw new AppError(403, 'NOT_ACCEPTED');
    }
    return { isGroup: talk.isGroup, memberIds: talk.members.map((member) => member.userId) };
  }

  /** Begins a call. If one goes on in this conversation already, I enter it. */
  async function start(me: Me, conversationId: string, kind: Call['kind']): Promise<Entrance> {
    const { isGroup, memberIds } = await checkTalk(me.id, conversationId);
    // No waiting between here and store.add: two people may press at the same moment.
    const old = store.inTalk(conversationId);
    if (old) return enter(me, old);
    if (store.ofPerson(me.id)) throw new AppError(409, 'IN_CALL');
    const other = isGroup ? undefined : memberIds.find((userId) => userId !== me.id);
    if (other && store.ofPerson(other)) throw new AppError(409, 'PERSON_BUSY');

    const id = randomUUID();
    const room = rooms.prefix + id;
    const isReady = rooms.open(room);
    const call: Call = {
      id, room, conversationId, isGroup, kind, callerId: me.id, startedAt: Date.now(), answeredAt: null,
      guests: new Map([[me.id, newGuest(me)]]), declined: new Set(), isReady,
    };
    store.add(call);
    try {
      await isReady;
    } catch {
      store.remove(call);
      throw new AppError(503, 'CALLS_UNAVAILABLE');
    }
    tellCall(conversationId, memberIds);
    return openDoor(me, call);
  }

  async function join(me: Me, id: string): Promise<Entrance> {
    const call = store.get(id);
    if (!call) throw new AppError(404, 'NOT_FOUND');
    await checkTalk(me.id, call.conversationId);
    return enter(me, call);
  }

  async function enter(me: Me, call: Call): Promise<Entrance> {
    if (await isHidden(call, me.id)) throw new AppError(404, 'NOT_FOUND');
    await call.isReady.catch(() => {
      throw new AppError(503, 'CALLS_UNAVAILABLE');
    });
    // No waiting between here and guests.set: this is how only one person takes the last place.
    if (store.get(call.id) !== call) throw new AppError(404, 'NOT_FOUND'); // it has ended a moment ago
    const old = call.guests.get(me.id);
    if (!old) {
      if (store.ofPerson(me.id)) throw new AppError(409, 'IN_CALL');
      if (call.guests.size >= MAX_PEOPLE) throw new AppError(409, 'CALL_FULL');
      call.answeredAt ??= Date.now();
    }
    // The same person from another window keeps his identity: LiveKit puts the first window out.
    call.guests.set(me.id, { ...newGuest(me), identity: old?.identity ?? randomUUID() });
    call.declined.delete(me.id);
    void tell(call);
    return openDoor(me, call);
  }

  async function openDoor(me: Me, call: Call): Promise<Entrance> {
    const { identity } = call.guests.get(me.id) ?? newGuest(me);
    return { call: await toView(call, me.id), url: rooms.url, token: await rooms.tokenFor(call.room, identity) };
  }

  /** Two people: the call is over. A group: only my window goes away. */
  async function decline(myId: string, id: string): Promise<void> {
    const call = store.get(id);
    if (!call) throw new AppError(404, 'NOT_FOUND');
    await checkTalk(myId, call.conversationId);
    if (call.guests.has(myId)) return; // I have answered in another window
    if (!call.isGroup) return end(call);
    call.declined.add(myId);
    tellCall(call.conversationId, [myId]);
  }

  /** Doing it twice is not an error. */
  async function leave(userId: string, id: string): Promise<void> {
    const call = store.get(id);
    if (!call?.guests.delete(userId)) return;
    if (call.guests.size === 0 || !call.isGroup) await end(call);
    else await tell(call);
  }

  /** Closes the call for everybody and writes a line about it into the conversation. */
  async function end(call: Call): Promise<void> {
    if (!store.remove(call)) return;
    rooms.close(call.room).catch(() => {}); // LiveKit closes an empty room itself
    const { conversationId, callerId, answeredAt } = call;
    await db.$transaction(async (tx) => {
      const talk = await tx.$queryRaw<object[]>`SELECT "id" FROM "Conversation" WHERE "id" = ${conversationId} FOR UPDATE`;
      if (talk.length === 0 || (await tx.user.count({ where: { id: callerId } })) === 0) return; // deleted during the call
      const result = answeredAt ? { event: 'CALL' as const, durationSec: Math.round((Date.now() - answeredAt) / 1000) } : { event: 'MISSED' as const };
      await tx.message.create({ data: { conversationId, senderId: callerId, kind: 'EVENT', ...result } });
    });
    const people = await tell(call);
    tellChanged(conversationId, people);
  }

  /** All members ask the server about the call again. */
  async function tell({ conversationId }: Call): Promise<string[]> {
    const members = await db.conversationMember.findMany({ where: { conversationId }, select: { userId: true } });
    const people = members.map((member) => member.userId);
    tellCall(conversationId, people);
    return people;
  }

  /** Ends the calls that nobody has answered. It runs every second. */
  async function endMissed(): Promise<void> {
    const old = store.all().filter((call) => !call.answeredAt && Date.now() >= call.startedAt + RING_TIME);
    await Promise.all(old.map(end));
  }

  /** Compares every call with LiveKit and with the rights. It runs every 10 seconds. */
  async function checkAll(): Promise<void> {
    await Promise.all(store.all().map((call) => checkCall(call).catch((error: Error) => console.error('A call was not checked:', error.name))));
  }

  async function checkCall(call: Call): Promise<void> {
    await call.isReady;
    const now = Date.now();
    const inside = await rooms.people(call.room);
    for (const guest of call.guests.values()) {
      if (inside.includes(guest.identity)) Object.assign(guest, { seenAt: now, isConnected: true });
    }
    const lost = [...call.guests].filter(([, guest]) => now - guest.seenAt >= (guest.isConnected ? LOST_TIME : WAY_TIME)).map(([userId]) => userId);
    const out = [...lost, ...await withoutRight(call)];
    for (const userId of new Set(out)) await leave(userId, call.id);
    if (store.get(call.id) !== call) return; // the room is closed for everybody

    const known = [...call.guests.values()].map((guest) => guest.identity);
    // Also the ones who left a moment ago: their old tokens must not work.
    await Promise.all(inside.filter((identity) => !known.includes(identity)).map((identity) => rooms.remove(call.room, identity)));
  }

  /** Who has lost the session, was banned, is not a member any more or was blocked by another person in the call. */
  async function withoutRight(call: Call): Promise<string[]> {
    const ids = [...call.guests.keys()];
    const sessions = await db.session.findMany({
      where: { tokenHash: { in: [...call.guests.values()].map((guest) => guest.tokenHash) }, expiresAt: { gt: new Date() }, user: { bannedAt: null } },
      select: { userId: true },
    });
    const members = await db.conversationMember.findMany({ where: { conversationId: call.conversationId, userId: { in: ids } }, select: { userId: true } });
    const blocks = await db.block.findMany({ where: { blockerId: { in: ids }, blockedId: { in: ids } }, select: { blockedId: true } });
    return ids.filter((userId) => !sessions.some((session) => session.userId === userId)
      || !members.some((member) => member.userId === userId) || blocks.some((block) => block.blockedId === userId));
  }

  return { list, start, join, decline, leave, endMissed, checkAll, clean: rooms.clean };
}

const newGuest = ({ tokenHash }: Me) => ({ tokenHash, identity: randomUUID(), seenAt: Date.now(), isConnected: false });

/** The clocks of the calls. Call it once, when the server starts. */
export function startCalls(calls: Calls): void {
  calls.clean().catch((error: Error) => console.error('Old calls were not closed:', error.name));
  const log = (error: Error) => console.error('A call was not ended:', error.name);
  setInterval(() => void calls.endMissed().catch(log), 1_000).unref();
  setInterval(() => void calls.checkAll().catch(log), 10_000).unref();
}
