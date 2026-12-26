// Единственное место, которое говорит с LiveKit. Видео идёт через их сервер (docs/adr/0006).
import { AccessToken, DataPacket_Kind, RoomServiceClient, TrackSource, type VideoGrant } from 'livekit-server-sdk';
import type { LiveKitConfig } from '../../core/config.js';

export const MAX_VIEWERS = 5;

/** С токеном только входят, поэтому хватает минуты. Кто уже вошёл, остаётся в комнате. */
export const TOKEN_LIFE = 60; // секунд
const EMPTY_ROOM_LIFE = 60; // секунд: пустую комнату LiveKit закроет сам

/** Комнаты для видео. В тестах вместо LiveKit стоит подделка. */
export type VideoRooms = {
  /** Адрес, к которому подключается браузер. */
  url: string;
  open(room: string): Promise<void>;
  /** Закрывает комнату и отключает всех, кто в ней. */
  close(room: string): Promise<void>;
  /** Имена комнат, которые начинаются так. */
  list(start: string): Promise<string[]>;
  /** Кто сейчас в комнате. Комнаты нет: никого. */
  people(room: string): Promise<string[]>;
  /** Выводит человека и отменяет все его старые токены, даже если он ещё не вошёл. */
  putOut(room: string, person: string): Promise<void>;
  /** Сообщение этим людям в комнате. */
  tell(room: string, people: string[], message: object): Promise<void>;
  tokenFor(role: 'host' | 'viewer', room: string, person: string): Promise<string>;
};

/**
 * LiveKit даёт любое право, о котором токен молчит. Поэтому каждое «нельзя» написано явно.
 * Комментарии и сердца отправляет только наш сервер, так что canPublishData нет ни у кого.
 */
const rights: Record<'host' | 'viewer', VideoGrant> = {
  host: { canPublish: true, canPublishSources: [TrackSource.CAMERA, TrackSource.MICROPHONE], canSubscribe: true, canPublishData: false },
  viewer: { canPublish: false, canSubscribe: true, canPublishData: false },
};

export function createVideoRooms({ url, apiKey, apiSecret }: LiveKitConfig): VideoRooms {
  const service = new RoomServiceClient(url, apiKey, apiSecret, { requestTimeout: 10 });
  return {
    url,
    async open(room) {
      await service.createRoom({ name: room, emptyTimeout: EMPTY_ROOM_LIFE, departureTimeout: EMPTY_ROOM_LIFE, maxParticipants: MAX_VIEWERS + 1 });
    },
    close: (room) => unlessMissing(service.deleteRoom(room), undefined),
    list: async (start) => (await service.listRooms()).map(({ name }) => name).filter((name) => name.startsWith(start)),
    people: async (room) => (await unlessMissing(service.listParticipants(room), [])).map(({ identity }) => identity),
    putOut(room, person) {
      // Без revokeTokenTs LiveKit оставил бы токены последней минуты. Берём следующую секунду: токен этой секунды тоже старый.
      const revokeTokenTs = BigInt(Math.floor(Date.now() / 1000) + 1);
      return unlessMissing(service.removeParticipant(room, person, { revokeTokenTs }), undefined);
    },
    tell: (room, people, message) =>
      service.sendData(room, new TextEncoder().encode(JSON.stringify(message)), DataPacket_Kind.RELIABLE, { destinationIdentities: people }),
    tokenFor(role, room, person) {
      const token = new AccessToken(apiKey, apiSecret, { identity: person, ttl: TOKEN_LIFE });
      token.addGrant({ roomJoin: true, room, ...rights[role] });
      return token.toJwt();
    },
  };
}

/** «Такого нет» для нас не ошибка: человек уже вышел или комната уже закрыта. */
async function unlessMissing<T>(answer: Promise<T>, nothing: T): Promise<T> {
  try {
    return await answer;
  } catch (error) {
    if ((error as { code?: string }).code === 'not_found') return nothing;
    throw error;
  }
}
