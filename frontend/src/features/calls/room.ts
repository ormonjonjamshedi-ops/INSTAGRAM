// The only place of the site that knows LiveKit. This file is loaded when a person calls or answers, not before.
import {
  createLocalAudioTrack, createLocalVideoTrack, DisconnectReason, Room, RoomEvent, Track,
  type LocalAudioTrack, type LocalVideoTrack, type Participant, type VideoTrack,
} from 'livekit-client';
import type { CallKind } from './api';

export type DeviceProblem = 'denied' | 'missing' | 'busy' | 'unsupported';
export type Devices = { audio: LocalAudioTrack; video: LocalVideoTrack | null; cameraProblem: DeviceProblem | null };

/** How one person looks right now. */
export type Seat = { identity: string; isMe: boolean; hasSound: boolean; isSpeaking: boolean; video: VideoTrack | null };
export type RoomLook = { seats: Seat[]; isLost: boolean }; // isLost: the connection is broken, LiveKit tries again

/** Why the call has ended. `moved`: I have opened it in another tab. */
export type EndReason = 'over' | 'moved' | 'lost';

const camera = { facingMode: 'user' } as const;

/** Asks for the microphone, and for the camera in a video call. Without the camera the call still works. */
export async function openDevices(kind: CallKind): Promise<Devices> {
  // Without https the browser gives no devices at all.
  if (!navigator.mediaDevices?.getUserMedia) throw new DOMException('', 'NotSupportedError');
  const audio = await createLocalAudioTrack({ echoCancellation: true, noiseSuppression: true });
  if (kind === 'VOICE') return { audio, video: null, cameraProblem: null };
  try {
    return { audio, video: await createLocalVideoTrack(camera), cameraProblem: null };
  } catch (error) {
    return { audio, video: null, cameraProblem: problemOf(error) };
  }
}

export function closeDevices({ audio, video }: Devices): void {
  audio.stop();
  video?.stop();
}

export type CallRoom = Awaited<ReturnType<typeof enterRoom>>;

type EnterOptions = { url: string; token: string; devices: Devices; onLook: (look: RoomLook) => void; onEnd: (reason: EndReason) => void };

export async function enterRoom({ url, token, devices, onLook, onEnd }: EnterOptions) {
  const room = new Room({ adaptiveStream: true, dynacast: true }); // a small picture on the screen takes little internet
  let isLost = false;
  let isLeaving = false;

  const show = () => onLook({ isLost, seats: [room.localParticipant, ...room.remoteParticipants.values()].map((one) => seatOf(one, one === room.localParticipant)) });
  const showLost = (value: boolean) => () => {
    isLost = value;
    show();
  };
  for (const event of [
    RoomEvent.ParticipantConnected, RoomEvent.ParticipantDisconnected, RoomEvent.TrackMuted, RoomEvent.TrackUnmuted,
    RoomEvent.LocalTrackPublished, RoomEvent.LocalTrackUnpublished, RoomEvent.ActiveSpeakersChanged,
  ] as const) room.on(event, show);
  room.on(RoomEvent.TrackSubscribed, (track) => {
    if (track.kind === Track.Kind.Audio) track.attach(); // makes an <audio> and plays it
    show();
  });
  room.on(RoomEvent.TrackUnsubscribed, (track) => {
    track.detach();
    show();
  });
  room.on(RoomEvent.Reconnecting, showLost(true));
  room.on(RoomEvent.SignalReconnecting, showLost(true));
  room.on(RoomEvent.Reconnected, showLost(false));

  try {
    await room.connect(url, token);
    await room.localParticipant.publishTrack(devices.audio);
    if (devices.video) await room.localParticipant.publishTrack(devices.video);
  } catch (error) {
    await room.disconnect();
    closeDevices(devices);
    throw error;
  }
  room.on(RoomEvent.Disconnected, (reason) => {
    closeDevices(devices);
    if (!isLeaving) onEnd(endOf(reason));
  });
  if (room.state === 'disconnected') throw new Error('The call has ended'); // while we were publishing
  show();

  return {
    setSound: (isOn: boolean) => room.localParticipant.setMicrophoneEnabled(isOn),
    setCamera: (isOn: boolean) => room.localParticipant.setCameraEnabled(isOn, camera),
    /** Turns the camera and the microphone off for real: their lamps go out. */
    async leave() {
      isLeaving = true;
      await room.disconnect(true);
      closeDevices(devices);
    },
  };
}

function seatOf(person: Participant, isMe: boolean): Seat {
  const video = person.isCameraEnabled ? person.getTrackPublication(Track.Source.Camera)?.videoTrack : undefined;
  return { identity: person.identity, isMe, hasSound: person.isMicrophoneEnabled, isSpeaking: person.isSpeaking, video: video ?? null };
}

function endOf(reason?: DisconnectReason): EndReason {
  if (reason === DisconnectReason.DUPLICATE_IDENTITY) return 'moved';
  return reason === DisconnectReason.ROOM_DELETED || reason === DisconnectReason.PARTICIPANT_REMOVED ? 'over' : 'lost';
}

export function problemOf(error: unknown): DeviceProblem {
  const name = error instanceof Error || error instanceof DOMException ? error.name : '';
  if (name === 'NotSupportedError') return 'unsupported';
  if (name === 'NotAllowedError' || name === 'SecurityError') return 'denied';
  return name === 'NotFoundError' || name === 'OverconstrainedError' ? 'missing' : 'busy'; // busy: another program uses it
}
