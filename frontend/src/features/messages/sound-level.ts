// How loud is the microphone? A microphone that is switched off gives a recording without any sound.

const SILENCE = 0.003; // the loudest moment of a dead microphone is below this, a quiet voice is above 0.01
const PART = 16_384; // about a third of a second: we look five times a second, so nothing is missed

export function listenTo(sound: MediaStream) {
  let context: AudioContext | undefined;
  let analyser: AnalyserNode | undefined;
  let loudest: number | null = null; // null = nothing was measured
  try {
    context = new AudioContext();
    analyser = context.createAnalyser();
    analyser.fftSize = PART;
    context.createMediaStreamSource(sound).connect(analyser);
    context.resume().catch(() => {});
  } catch {
    // An old browser: the voice is recorded without measuring.
  }
  const part = new Float32Array(PART);

  return {
    /** From 0 to 1, or null when it cannot be measured. */
    measure(): number | null {
      if (!analyser || context?.state !== 'running') return null;
      analyser.getFloatTimeDomainData(part);
      const level = part.reduce((max, value) => Math.max(max, Math.abs(value)), 0);
      loudest = Math.max(loudest ?? 0, level);
      return level;
    },
    wasSilent: () => loudest !== null && loudest < SILENCE,
    close: () => void context?.close().catch(() => {}),
  };
}
