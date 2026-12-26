// Подключение к комнате LiveKit. Библиотека большая, поэтому она загружается только здесь и только при входе.
import type { DisconnectReason, Room } from 'livekit-client';
import type { Entrance, LiveMessage } from './api';

/** ended: эфир закончен. elsewhere: я открыл его в другом табе. lost: связь пропала совсем. */
export type LastWord = 'ended' | 'elsewhere' | 'lost';

export type RoomEvents = {
  onClose: (why: LastWord) => void;
  onViewers: (count: number) => void;
  onMessage: (message: LiveMessage) => void;
  /** Браузер не дал включить звук сам: нужна кнопка. */
  onSound?: (isBlocked: boolean) => void;
};
export type RoomLine = { leave: () => void; turnSoundOn: () => void };

/** Владелец: отправляет свою картинку и звук. */
export async function goOnAir(entrance: Entrance, stream: MediaStream, events: RoomEvents): Promise<RoomLine> {
  const { Room, Track } = await import('livekit-client');
  const room = new Room();
  return connect(room, entrance, events, async () => {
    for (const track of stream.getTracks()) {
      await room.localParticipant.publishTrack(track, { source: track.kind === 'video' ? Track.Source.Camera : Track.Source.Microphone });
    }
  });
}

/** Зритель: получает картинку и звук владельца в элемент <video>. */
export async function watch(entrance: Entrance, video: HTMLVideoElement, events: RoomEvents): Promise<RoomLine> {
  const { Room, RoomEvent } = await import('livekit-client');
  const room = new Room();
  room.on(RoomEvent.TrackSubscribed, (track) => track.attach(video));
  room.on(RoomEvent.TrackUnsubscribed, (track) => track.detach(video));
  return connect(room, entrance, events);
}

async function connect(room: Room, { url, token }: Entrance, events: RoomEvents, then?: () => Promise<void>): Promise<RoomLine> {
  const { DisconnectReason, RoomEvent } = await import('livekit-client');
  // Остальные в комнате: у владельца это все зрители, а у зрителя владелец и другие зрители, то есть вместе с ним столько же.
  const count = () => events.onViewers(room.remoteParticipants.size);
  const close = (why?: DisconnectReason) => {
    // Выведенному зрителю говорим то же, что и всем: он не должен узнать про блок.
    const isEnd = why === DisconnectReason.ROOM_DELETED || why === DisconnectReason.PARTICIPANT_REMOVED;
    events.onClose(isEnd ? 'ended' : why === DisconnectReason.DUPLICATE_IDENTITY ? 'elsewhere' : 'lost');
  };

  room.on(RoomEvent.ParticipantConnected, count).on(RoomEvent.ParticipantDisconnected, count);
  room.on(RoomEvent.AudioPlaybackStatusChanged, () => events.onSound?.(!room.canPlaybackAudio));
  room.on(RoomEvent.DataReceived, (data) => events.onMessage(JSON.parse(new TextDecoder().decode(data)) as LiveMessage));
  try {
    await room.connect(url, token);
    await then?.();
  } catch (error) {
    void room.disconnect(false);
    throw error;
  }
  count();
  room.on(RoomEvent.Disconnected, close);
  return {
    leave: () => {
      room.off(RoomEvent.Disconnected, close); // уходим сами
      void room.disconnect(false); // false: камеру выключает use-camera.ts, а не библиотека
    },
    turnSoundOn: () => void room.startAudio(),
  };
}
