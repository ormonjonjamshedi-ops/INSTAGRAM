// The sound of an incoming call. It is made by the browser itself, there is no file.

const PAUSE = 2_000;

/** Rings until the returned function is called. If the browser does not allow sounds yet, the window is silent. */
export function ring(): () => void {
  if (!globalThis.AudioContext) return () => {};
  const audio = new AudioContext();
  const play = () => {
    if (audio.state !== 'running') return;
    [0, 0.25, 0.5].forEach((delay, i) => beep(audio, audio.currentTime + delay, [660, 830, 990][i]!));
  };
  audio.resume().then(play).catch(() => {});
  const timer = setInterval(play, PAUSE);
  return () => {
    clearInterval(timer);
    audio.close().catch(() => {});
  };
}

function beep(audio: AudioContext, start: number, height: number) {
  const tone = audio.createOscillator();
  const loudness = audio.createGain();
  tone.frequency.value = height;
  loudness.gain.setValueAtTime(0.15, start);
  loudness.gain.exponentialRampToValueAtTime(0.001, start + 0.4); // softly to silence
  tone.connect(loudness).connect(audio.destination);
  tone.start(start);
  tone.stop(start + 0.4);
}
