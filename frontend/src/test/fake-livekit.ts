// Подделка livekit-client и камеры для тестов. `rooms` это все комнаты, к которым подключался сайт.
import { act } from '@testing-library/react';
import { vi } from 'vitest';

type Listener = (...args: unknown[]) => void;

export class FakeRoom {
  static rooms: FakeRoom[] = [];
  static problem: Error | null = null;
  listeners = new Map<string, Set<Listener>>();
  connected: string[] = [];
  published: string[] = [];
  isLeft = false;
  remoteParticipants = new Map<string, object>();
  canPlaybackAudio = true;
  startAudio = vi.fn();
  localParticipant = { publishTrack: async (_track: unknown, { source }: { source: string }) => void this.published.push(source) };

  constructor() { FakeRoom.rooms.push(this); }
  on(name: string, listener: Listener) { this.listeners.set(name, (this.listeners.get(name) ?? new Set()).add(listener)); return this; }
  off(name: string, listener: Listener) { this.listeners.get(name)?.delete(listener); return this; }
  async connect(url: string, token: string) {
    if (FakeRoom.problem) throw FakeRoom.problem;
    this.connected = [url, token];
  }
  async disconnect() { this.isLeft = true; }
  /** В комнате стало столько других людей. */
  fill(count: number) {
    this.remoteParticipants = new Map(Array.from({ length: count }, (_, index) => [String(index), {}]));
    this.say('participantConnected');
  }
  /** Наш сервер через LiveKit послал всем комментарий или сердце. */
  tell(message: object) { this.say('dataReceived', new TextEncoder().encode(JSON.stringify(message))); }
  /** LiveKit что-то сообщает сайту. */
  say(name: string, ...args: unknown[]) { act(() => this.listeners.get(name)?.forEach((listener) => listener(...args))); }
}

export const library = {
  Room: FakeRoom,
  RoomEvent: {
    Disconnected: 'disconnected', TrackSubscribed: 'trackSubscribed', TrackUnsubscribed: 'trackUnsubscribed', DataReceived: 'dataReceived',
    ParticipantConnected: 'participantConnected', ParticipantDisconnected: 'participantDisconnected', AudioPlaybackStatusChanged: 'audioPlaybackChanged',
  },
  DisconnectReason: { DUPLICATE_IDENTITY: 2, PARTICIPANT_REMOVED: 4, ROOM_DELETED: 5 },
  Track: { Source: { Camera: 'camera', Microphone: 'microphone' } },
};

/** Камера с двумя дорожками. `error` это ответ браузера, например new DOMException('', 'NotAllowedError'). */
export function fakeCamera() {
  const tracks = ['video', 'audio'].map((kind) => ({ kind, stop: vi.fn() }));
  const camera = { tracks, error: null as Error | null, asked: 0 };
  Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: {
    getUserMedia: async () => {
      camera.asked += 1;
      if (camera.error) throw camera.error;
      return { getTracks: () => tracks };
    },
  } });
  return camera;
}
