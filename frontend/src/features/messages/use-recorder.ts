// Records a voice with the microphone, 60 seconds at most.
import { useEffect, useRef, useState } from 'react';
import { listenTo } from './sound-level';

const MAX_SECONDS = 60;
const SOUND_BITS = 64_000; // per second: 60 seconds are about 0.5 MB
/** Every phone can play MP4, so it is the first. */
const types = ['audio/mp4;codecs=mp4a.40.2', 'audio/webm;codecs=opus', 'audio/ogg;codecs=opus'];

export type Voice = { file: Blob; url: string; seconds: number; isSilent: boolean };
export type RecordError = 'noPermission' | 'noMicrophone' | 'notSupported' | 'recordFailed';

type State =
  | { step: 'idle'; error?: RecordError }
  | { step: 'asking' } // the browser asks the person about the microphone
  | { step: 'recording'; seconds: number; level: number | null } // level: how loud it is now, from 0 to 1
  | { step: 'done'; voice: Voice };

export function useRecorder() {
  const [state, setState] = useState<State>({ step: 'idle' });
  const work = useRef<{ stop: () => void; cancel: () => void } | null>(null);
  useEffect(() => () => work.current?.cancel(), []); // the person leaves: turn the microphone off

  async function start() {
    const type = globalThis.MediaRecorder && types.find((one) => MediaRecorder.isTypeSupported(one));
    if (!type || !navigator.mediaDevices) return setState({ step: 'idle', error: 'notSupported' });

    let isCancelled = false;
    work.current = { stop: () => {}, cancel: () => { isCancelled = true; } };
    setState({ step: 'asking' });
    try {
      const sound = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (isCancelled) return turnOff(sound);
      work.current = record(sound, type, setState);
    } catch (error) {
      if (!isCancelled) setState({ step: 'idle', error: reasonOf(error) });
    }
  }

  return {
    state,
    start: () => void start(),
    stop: () => work.current?.stop(),
    /** Forgets everything that was recorded. */
    cancel() {
      work.current?.cancel();
      work.current = null;
      setState({ step: 'idle' });
    },
  };
}

function record(sound: MediaStream, type: string, setState: (state: State) => void) {
  const recorder = new MediaRecorder(sound, { mimeType: type, audioBitsPerSecond: SOUND_BITS });
  const ear = listenTo(sound);
  const parts: Blob[] = [];
  const begin = performance.now();
  let isCancelled = false;
  let url = '';
  const seconds = () => Math.min(MAX_SECONDS, (performance.now() - begin) / 1000);

  function look() {
    if (recorder.state === 'inactive') return;
    const level = ear.measure();
    if (seconds() >= MAX_SECONDS) recorder.stop();
    else setState({ step: 'recording', seconds: Math.floor(seconds()), level });
  }
  const timer = setInterval(look, 200);

  recorder.ondataavailable = ({ data }) => {
    parts.push(data);
    look(); // a hidden tab has slow timers, but the sound still comes
  };
  recorder.onstop = () => {
    clearInterval(timer);
    ear.close();
    turnOff(sound);
    if (isCancelled) return;
    const file = new Blob(parts, { type: type.split(';')[0] });
    url = URL.createObjectURL(file);
    setState({ step: 'done', voice: { file, url, seconds: seconds(), isSilent: ear.wasSilent() } });
  };
  recorder.start(200); // gives a part of the sound five times a second
  setState({ step: 'recording', seconds: 0, level: null });

  return {
    stop: () => recorder.stop(),
    cancel() {
      isCancelled = true;
      clearInterval(timer);
      ear.close();
      turnOff(sound);
      if (recorder.state !== 'inactive') recorder.stop();
      if (url) URL.revokeObjectURL(url);
    },
  };
}

const turnOff = (sound: MediaStream) => sound.getTracks().forEach((track) => track.stop());

function reasonOf(error: unknown): RecordError {
  const name = error instanceof DOMException ? error.name : '';
  if (name === 'NotAllowedError' || name === 'SecurityError') return 'noPermission';
  return name === 'NotFoundError' ? 'noMicrophone' : 'recordFailed';
}
