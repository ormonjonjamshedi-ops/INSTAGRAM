// The only place that talks to LiveKit. The sound and the video go through their server (docs/adr/0007).
import { createHash } from 'node:crypto';
import { hostname } from 'node:os';
import { AccessToken, RoomServiceClient, TrackSource } from 'livekit-server-sdk';
import type { LiveKitConfig } from '../../core/config.js';

export const MAX_PEOPLE = 10;
const TOKEN_LIFE = 60; // seconds; a token only opens the door, who is inside stays inside
const EMPTY_ROOM_LIFE = 60; // seconds; LiveKit closes an empty room itself

/** The rooms of the calls. The tests put a fake here. */
export type CallRooms = {
  url: string; // where the browser connects
  prefix: string; // the names of all rooms of this server start with it
  open(room: string): Promise<void>;
  /** Closes the room and puts everybody out. */
  close(room: string): Promise<void>;
  /** The identities of the people who are really connected. */
  people(room: string): Promise<string[]>;
  /** Puts one person out. His old token does not work any more. */
  remove(room: string, identity: string): Promise<void>;
  tokenFor(room: string, identity: string): Promise<string>;
  /** Closes the rooms that were left before the server has started again. */
  clean(): Promise<void>;
};

export function createCallRooms({ url, apiKey, apiSecret }: LiveKitConfig, appOrigin: string): CallRooms {
  const service = new RoomServiceClient(url, apiKey, apiSecret, { requestTimeout: 10 });
  const site = new URL(appOrigin);
  // Two computers with one LiveKit project must not close the calls of each other.
  const computer = site.hostname === 'localhost' ? `-${createHash('sha256').update(hostname()).digest('hex').slice(0, 8)}` : '';
  const prefix = `call-${site.host}${computer}-`;
  return {
    url,
    prefix,
    async open(room) {
      await service.createRoom({ name: room, emptyTimeout: EMPTY_ROOM_LIFE, departureTimeout: EMPTY_ROOM_LIFE, maxParticipants: MAX_PEOPLE });
    },
    close: (room) => service.deleteRoom(room),
    people: async (room) => (await service.listParticipants(room)).map((person) => person.identity),
    // The next second: a token of this very second must die too.
    remove: (room, identity) => service.removeParticipant(room, identity, { revokeTokenTs: BigInt(Math.floor(Date.now() / 1000) + 1) }),
    tokenFor(room, identity) {
      const token = new AccessToken(apiKey, apiSecret, { identity, ttl: TOKEN_LIFE });
      // LiveKit gives every right that the token does not mention, so each "no" is written.
      token.addGrant({
        roomJoin: true, room, canSubscribe: true, canPublish: true, canPublishSources: [TrackSource.CAMERA, TrackSource.MICROPHONE],
        canPublishData: false, canUpdateOwnMetadata: false,
      });
      return token.toJwt();
    },
    async clean() {
      const old = (await service.listRooms()).filter((room) => room.name.startsWith(prefix));
      await Promise.all(old.map((room) => service.deleteRoom(room.name)));
    },
  };
}
