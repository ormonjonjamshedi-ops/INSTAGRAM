// The calls that go on right now. They live in the memory of this one server: a restart ends them all.

export type Guest = {
  tokenHash: string; // the session he has come with
  identity: string; // his random name in LiveKit, nobody learns there who he is
  seenAt: number; // when LiveKit had him last
  isConnected: boolean; // false: he has a token and is on his way
};

export type Call = {
  id: string;
  room: string;
  conversationId: string;
  isGroup: boolean;
  kind: 'VOICE' | 'VIDEO';
  callerId: string;
  startedAt: number;
  answeredAt: number | null; // when the second person has come
  guests: Map<string, Guest>; // by the id of the user
  declined: Set<string>;
  isReady: Promise<void>; // the room is made in LiveKit
};

export function createStore() {
  const calls = new Map<string, Call>();
  const all = () => [...calls.values()];
  return {
    all,
    get: (id: string) => calls.get(id),
    add: (call: Call) => void calls.set(call.id, call),
    /** false: somebody has ended this call a moment ago. */
    remove: (call: Call) => calls.delete(call.id),
    inTalk: (conversationId: string) => all().find((call) => call.conversationId === conversationId),
    ofPerson: (userId: string) => all().find((call) => call.guests.has(userId)),
  };
}
