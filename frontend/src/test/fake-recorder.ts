// The test browser has no microphone and plays nothing. This file pretends to have both.
import { act } from '@testing-library/react';
import { vi } from 'vitest';

export const recorder = {
  types: ['audio/mp4;codecs=mp4a.40.2', 'audio/webm;codecs=opus'], // what this browser can record
  error: null as string | null, // the name of the error when there is no microphone
  usedType: '',
  openMicrophones: 0,
  loudness: null as number | null, // from 0 to 1; null = the browser cannot measure it
  openContexts: 0,
};

class FakeRecorder {
  static isTypeSupported = (type: string) => recorder.types.includes(type);
  state = 'inactive';
  ondataavailable: ((event: { data: Blob }) => void) | null = null;
  onstop: (() => void) | null = null;
  constructor(_stream: unknown, options: { mimeType: string }) {
    recorder.usedType = options.mimeType;
  }
  start() { this.state = 'recording'; }
  stop() {
    if (this.state === 'inactive') return;
    this.state = 'inactive';
    queueMicrotask(() => act(() => {
      this.ondataavailable?.({ data: new Blob(['sound']) });
      this.onstop?.();
    }));
  }
}

class FakeAudioContext {
  get state() { return recorder.loudness === null ? 'suspended' : 'running'; }
  constructor() { recorder.openContexts += 1; }
  async resume() {}
  async close() { recorder.openContexts -= 1; }
  createMediaStreamSource() { return { connect() {} }; }
  createAnalyser() {
    return { fftSize: 2048, getFloatTimeDomainData: (part: Float32Array) => part.fill(-(recorder.loudness ?? 0)) };
  }
}

export function stubRecorder() {
  Object.assign(recorder, { types: ['audio/mp4;codecs=mp4a.40.2', 'audio/webm;codecs=opus'], error: null, usedType: '', openMicrophones: 0, loudness: null, openContexts: 0 });
  vi.stubGlobal('MediaRecorder', FakeRecorder);
  vi.stubGlobal('AudioContext', FakeAudioContext);
  const getUserMedia = async () => {
    if (recorder.error) throw new DOMException('no', recorder.error);
    recorder.openMicrophones += 1;
    let isOn = true;
    const stop = () => { // stopping twice is allowed
      if (isOn) recorder.openMicrophones -= 1;
      isOn = false;
    };
    return { getTracks: () => [{ stop }] };
  };
  Object.defineProperty(navigator, 'mediaDevices', { value: { getUserMedia }, configurable: true });
}

/** Players only change their state. */
export function stubPlayers() {
  const say = (player: HTMLMediaElement, what: string) => player.dispatchEvent(new Event(what));
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(async function (this: HTMLMediaElement) { say(this, 'play'); });
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(function (this: HTMLMediaElement) { say(this, 'pause'); });
}
