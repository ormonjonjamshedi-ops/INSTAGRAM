// A small fake of LiveKit for the tests: no internet, no camera. `fake.rooms` are all rooms the site has entered.
import { act } from '@testing-library/react';
import { vi } from 'vitest';

type Listener = (value?: unknown) => void;
const refusal = (name: string) => Object.assign(new Error('refused'), { name });

class FakeTrack {
  isStopped = false;
  attach = vi.fn();
  detach = vi.fn();
  constructor(readonly kind: 'audio' | 'video') { fake.tracks.push(this); }
  stop() { this.isStopped = true; }
}

class FakePerson {
  isMicrophoneEnabled = true;
  isSpeaking = false;
  camera: FakeTrack | null = null;
  constructor(public identity: string) {}
  get isCameraEnabled() { return this.camera !== null; }
  getTrackPublication() { return { videoTrack: this.camera ?? undefined }; }
}

class FakeMe extends FakePerson {
  constructor(private room: FakeRoom) { super('me'); }
  async publishTrack(track: FakeTrack) { if (track.kind === 'video') this.camera = track; }
  async setMicrophoneEnabled(isOn: boolean) {
    this.isMicrophoneEnabled = isOn;
    this.room.emit(isOn ? 'trackUnmuted' : 'trackMuted');
  }
  async setCameraEnabled(isOn: boolean) {
    if (isOn && fake.cameraError) throw refusal(fake.cameraError);
    this.camera?.stop();
    this.camera = isOn ? new FakeTrack('video') : null;
    this.room.emit(isOn ? 'trackUnmuted' : 'trackMuted');
  }
}

class FakeRoom {
  state = 'disconnected';
  token = '';
  localParticipant = new FakeMe(this);
  remoteParticipants = new Map<string, FakePerson>();
  private listeners: Record<string, Listener[]> = {};
  constructor() { fake.rooms.push(this); }
  on(event: string, listener: Listener) { (this.listeners[event] ??= []).push(listener); }
  emit(event: string, value?: unknown) { act(() => this.listeners[event]?.forEach((listener) => listener(value))); }
  async connect(_url: string, token: string) {
    if (fake.isBroken) throw new Error('no answer');
    this.token = token;
    this.state = 'connected';
  }
  async disconnect() {
    this.state = 'disconnected';
    this.emit('disconnected', 1);
  }
  /** Another person comes in. */
  enter(identity: string) {
    const person = new FakePerson(identity);
    this.remoteParticipants.set(identity, person);
    this.emit('participantConnected');
    return person;
  }
}

export const fake = {
  rooms: [] as FakeRoom[],
  tracks: [] as FakeTrack[],
  isLoaded: false, // has the site asked for the library?
  isBroken: false,
  microphoneError: '',
  cameraError: '',
  reset() { Object.assign(fake, { rooms: [], tracks: [], isBroken: false, microphoneError: '', cameraError: '' }); },
};

export const makeLiveKit = () => {
  fake.isLoaded = true;
  return {
    Room: FakeRoom,
    Track: { Kind: { Audio: 'audio' }, Source: { Camera: 'camera' } },
    DisconnectReason: { DUPLICATE_IDENTITY: 2, PARTICIPANT_REMOVED: 4, ROOM_DELETED: 5 },
    RoomEvent: {
      ParticipantConnected: 'participantConnected', ParticipantDisconnected: 'participantDisconnected', TrackMuted: 'trackMuted', TrackUnmuted: 'trackUnmuted',
      LocalTrackPublished: 'localTrackPublished', LocalTrackUnpublished: 'localTrackUnpublished', ActiveSpeakersChanged: 'activeSpeakersChanged',
      TrackSubscribed: 'trackSubscribed', TrackUnsubscribed: 'trackUnsubscribed', Reconnecting: 'reconnecting', SignalReconnecting: 'signalReconnecting',
      Reconnected: 'reconnected', Disconnected: 'disconnected',
    },
    async createLocalAudioTrack() {
      if (fake.microphoneError) throw refusal(fake.microphoneError);
      return new FakeTrack('audio');
    },
    async createLocalVideoTrack() {
      if (fake.cameraError) throw refusal(fake.cameraError);
      return new FakeTrack('video');
    },
  };
};
