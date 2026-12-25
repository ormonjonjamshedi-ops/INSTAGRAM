// Подключение к комнате LiveKit. Библиотека большая, поэтому она загружается только здесь и только при входе.
import type { Room } from 'livekit-client';
import type { Entrance } from './api';

export type RoomLine = { leave: () => void };
type OnClose = () => void; // комнату закрыли или связь пропала совсем

/** Владелец: отправляет свою картинку и звук. */
export async function goOnAir({ url, token }: Entrance, stream: MediaStream, onClose: OnClose): Promise<RoomLine> {
  const { Room, RoomEvent, Track } = await import('livekit-client');
  const room = new Room();
  try {
    await room.connect(url, token);
    for (const track of stream.getTracks()) {
      await room.localParticipant.publishTrack(track, { source: track.kind === 'video' ? Track.Source.Camera : Track.Source.Microphone });
    }
  } catch (error) {
    void room.disconnect(false);
    throw error;
  }
  room.on(RoomEvent.Disconnected, onClose);
  return lineOf(room, () => room.off(RoomEvent.Disconnected, onClose));
}

/** Зритель: получает картинку и звук владельца в элемент <video>. */
export async function watch({ url, token }: Entrance, video: HTMLVideoElement, onClose: OnClose): Promise<RoomLine> {
  const { Room, RoomEvent } = await import('livekit-client');
  const room = new Room();
  room.on(RoomEvent.TrackSubscribed, (track) => track.attach(video));
  room.on(RoomEvent.TrackUnsubscribed, (track) => track.detach(video));
  try {
    await room.connect(url, token);
  } catch (error) {
    void room.disconnect(false);
    throw error;
  }
  room.on(RoomEvent.Disconnected, onClose);
  return lineOf(room, () => room.off(RoomEvent.Disconnected, onClose));
}

/** Когда уходим сами, onClose не нужен. */
function lineOf(room: Room, forget: () => void): RoomLine {
  return {
    leave: () => {
      forget();
      void room.disconnect(false); // false: камеру выключает use-camera.ts, а не библиотека
    },
  };
}
