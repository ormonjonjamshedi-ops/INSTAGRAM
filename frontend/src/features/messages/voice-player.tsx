// Plays a voice message: the button, how much is played, and the time.
import { Pause, Play } from 'lucide-react';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { clockOf } from './time';

let playing: HTMLAudioElement | null = null; // only one voice plays at a time

type VoicePlayerProps = { url: string; seconds: number }; // a recorded file often does not know its own length, so we tell it

export function VoicePlayer({ url, seconds }: VoicePlayerProps) {
  const { t } = useTranslation('messages');
  const player = useRef<HTMLAudioElement>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [hasFailed, setHasFailed] = useState(false);
  const [time, setTime] = useState(0);
  const percent = seconds > 0 ? Math.min(100, Math.round((time / seconds) * 100)) : 0;
  const name = t(isPlaying ? 'pause' : 'play');

  function press() {
    const voice = player.current!;
    if (isPlaying) return voice.pause();
    if (playing !== voice) playing?.pause();
    playing = voice;
    setHasFailed(false);
    voice.play().catch((error: Error) => {
      if (error.name !== 'AbortError') setHasFailed(true); // AbortError: another voice was started at once
    });
  }

  function end() {
    setIsPlaying(false);
    setTime(0);
  }

  return (
    <div>
      <audio ref={player} src={url} preload="none" onPlay={() => setIsPlaying(true)} onPause={() => setIsPlaying(false)}
        onTimeUpdate={(event) => setTime(event.currentTarget.currentTime)} onEnded={end} />
      <div className="flex items-center gap-3">
        <button type="button" aria-label={name} title={name} onClick={press} className="cursor-pointer rounded-full p-1 hover:opacity-70">
          {isPlaying ? <Pause aria-hidden className="size-5 fill-current" /> : <Play aria-hidden className="size-5 fill-current" />}
        </button>
        <div role="progressbar" aria-label={t('voice')} aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}
          className="relative h-1 w-24 overflow-hidden rounded-full sm:w-32">
          <div className="absolute inset-0 bg-current opacity-30" />
          <div className="absolute inset-y-0 left-0 bg-current" style={{ width: `${percent}%` }} />
        </div>
        <span className="text-xs tabular-nums">{clockOf(time > 0 ? time : seconds)}</span>
      </div>
      {hasFailed && <p role="alert" className="pt-1 text-xs">{t('playFailed')}</p>}
    </div>
  );
}
