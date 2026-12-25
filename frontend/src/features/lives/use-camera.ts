// Камера и микрофон владельца. Они включены, только пока открыта страница.
import { useCallback, useEffect, useState } from 'react';

export type CameraProblem = 'unsupported' | 'denied' | 'missing' | 'busy';

const wanted: MediaStreamConstraints = {
  video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } },
  audio: { echoCancellation: true, noiseSuppression: true },
};

export function useCamera() {
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [problem, setProblem] = useState<CameraProblem | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [isOff, setIsOff] = useState(false);

  useEffect(() => {
    if (isOff) return;
    let isGone = false;
    let mine: MediaStream | undefined;

    async function turnOn() {
      try {
        // Без https (кроме localhost) браузер не даёт камеру, и mediaDevices нет совсем.
        if (!navigator.mediaDevices?.getUserMedia) return setProblem('unsupported');
        mine = await navigator.mediaDevices.getUserMedia(wanted);
        if (isGone) return stop(mine); // человек ушёл, пока браузер спрашивал разрешение
        setStream(mine);
      } catch (error) {
        if (!isGone) setProblem(problemOf(error as Error));
      }
    }
    void turnOn();

    return () => {
      isGone = true;
      if (mine) stop(mine);
      setStream(null);
    };
  }, [attempt, isOff]);

  const retry = useCallback(() => {
    setProblem(null);
    setIsOff(false);
    setAttempt((count) => count + 1);
  }, []);
  /** Выключает камеру по-настоящему: гаснет и её лампочка. */
  const turnOff = useCallback(() => setIsOff(true), []);

  return { stream, problem, retry, turnOff };
}

const stop = (stream: MediaStream) => stream.getTracks().forEach((track) => track.stop());

function problemOf({ name }: Error): CameraProblem {
  if (name === 'NotAllowedError' || name === 'SecurityError') return 'denied';
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'missing';
  return 'busy'; // например, камеру держит другая программа
}
