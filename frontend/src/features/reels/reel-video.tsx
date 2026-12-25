// The video of a reel. One press: pause. Two presses: like. Holding the edge: double speed.
import { CircleAlert, FastForward, LoaderCircle, Play, Volume2, VolumeX } from 'lucide-react';
import { useEffect, useRef, useState, type MouseEvent, type PointerEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { quietButton } from '../../shared/ui/button-style';
import { BigHeart } from '../likes/heart-button';
import type { PostFile } from '../post/api';

const SECOND_PRESS = 250; // ms: after this time one press is only one press
const HOLD = 350; // ms
const EDGE = 0.25; // a part of the width
const HEART_TIME = 900; // ms

type ReelVideoProps = {
  file: PostFile;
  label: string;
  isCurrent: boolean;
  isMuted: boolean;
  onMute: (isMuted: boolean) => void;
  speed: number;
  isLoop: boolean;
  onEnd: () => void;
  onLike: () => void; // two presses. It never takes a like away
};

export function ReelVideo({ file, label, isCurrent, isMuted, onMute, speed, isLoop, onEnd, onLike }: ReelVideoProps) {
  const { t } = useTranslation('reels');
  const video = useRef<HTMLVideoElement>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [attempt, setAttempt] = useState(0); // a new number loads the file again
  const [isPaused, setIsPaused] = useState(false);
  const [isFast, setIsFast] = useState(false);
  const [time, setTime] = useState({ now: 0, all: 0 });
  const [hearts, setHearts] = useState<{ key: number; x: number; y: number }[]>([]);

  // A reel that has left the screen begins again next time.
  const [wasCurrent, setWasCurrent] = useState(isCurrent);
  if (wasCurrent !== isCurrent) {
    setWasCurrent(isCurrent);
    setIsPaused(false);
    setIsFast(false);
  }

  useEffect(() => {
    const player = video.current;
    if (!player) return;
    if (!isCurrent) {
      player.pause();
      player.currentTime = 0;
      return;
    }
    if (isPaused) return player.pause();
    player.play()?.catch((error: Error) => {
      // AbortError only means that we have left the video before it could start.
      if (error.name === 'NotAllowedError') setIsPaused(true);
    });
  }, [isCurrent, isPaused, attempt]);

  useEffect(() => {
    const player = video.current;
    if (player) player.defaultPlaybackRate = player.playbackRate = isFast ? 2 : speed; // the browser takes the default one when a file loads
  }, [isFast, speed, attempt]);

  useEffect(() => {
    if (!isCurrent) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.altKey || event.ctrlKey || event.metaKey || event.repeat) return;
      const target = event.target as Element;
      if (target.closest('dialog, input, textarea, [contenteditable]')) return;
      if (event.code === 'KeyM') onMute(!isMuted); // the place of the key: it is the same on a Cyrillic keyboard
      // A button that has the focus is pressed by Space itself.
      if (event.key === ' ' && !target.closest('button, a')) {
        event.preventDefault();
        setIsPaused((old) => !old);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isCurrent, isMuted, onMute]);

  const press = useRef({ last: -Infinity, wait: 0, hold: 0, wasHeld: false });
  useEffect(() => {
    const timers = press.current;
    return () => {
      clearTimeout(timers.wait);
      clearTimeout(timers.hold);
    };
  }, []);

  function onPress(event: MouseEvent<HTMLButtonElement>) {
    const now = press.current;
    if (now.wasHeld) {
      now.wasHeld = false; // this was the end of holding
      return;
    }
    const toggle = () => setIsPaused((old) => !old);
    if (event.detail === 0) return toggle(); // the keyboard
    clearTimeout(now.wait);
    if (event.timeStamp - now.last < SECOND_PRESS) {
      const box = event.currentTarget.getBoundingClientRect();
      const heart = { key: event.timeStamp, x: event.clientX - box.left, y: event.clientY - box.top };
      setHearts((old) => [...old, heart]);
      setTimeout(() => setHearts((old) => old.filter((other) => other !== heart)), HEART_TIME);
      onLike();
    } else {
      now.wait = window.setTimeout(toggle, SECOND_PRESS);
    }
    now.last = event.timeStamp;
  }

  function onPointerDown(event: PointerEvent<HTMLButtonElement>) {
    const now = press.current;
    now.wasHeld = false;
    clearTimeout(now.hold);
    const box = event.currentTarget.getBoundingClientRect();
    const part = (event.clientX - box.left) / box.width;
    if (event.button !== 0 || isPaused || (part > EDGE && part < 1 - EDGE)) return;
    now.hold = window.setTimeout(() => {
      now.wasHeld = true;
      setIsFast(true);
    }, HOLD);
  }

  function onPointerEnd() {
    clearTimeout(press.current.hold);
    setIsFast(false);
  }

  function retry() {
    setState('loading');
    setAttempt(attempt + 1);
  }

  const round = 'rounded-full bg-bg/50';
  // A tall video fills the screen, a wide one is shown whole.
  const fit = file.height > file.width ? 'object-cover' : 'object-contain';
  return (
    <>
      {state !== 'failed' && (
        <video key={attempt} ref={video} src={file.url} aria-label={label} muted={isMuted} loop={isLoop} playsInline preload="auto"
          className={`absolute inset-0 size-full ${fit}`}
          onCanPlay={() => setState('ready')} onWaiting={() => setState('loading')} onPlaying={() => setState('ready')}
          onError={() => setState('failed')} onEnded={onEnd}
          onTimeUpdate={({ currentTarget: { currentTime, duration } }) => setTime({ now: currentTime, all: duration || 0 })} />
      )}
      <button type="button" aria-label={isPaused ? t('play') : t('pause')} onClick={onPress}
        onPointerDown={onPointerDown} onPointerUp={onPointerEnd} onPointerCancel={onPointerEnd} onPointerLeave={onPointerEnd}
        onContextMenu={(event) => event.preventDefault()} // a long touch must not open the menu of the browser
        className="absolute inset-0 cursor-pointer touch-pan-y -outline-offset-4 select-none [-webkit-touch-callout:none]" />

      <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
        {isPaused && state !== 'failed' && (
          <span className="absolute inset-0 flex items-center justify-center"><Play className={`size-20 fill-current p-5 pl-6 ${round}`} /></span>
        )}
        {state === 'loading' && isCurrent && !isPaused && (
          <span className="absolute inset-0 flex items-center justify-center"><LoaderCircle className="size-10 animate-spin" /></span>
        )}
        {isFast && (
          <span className={`absolute top-16 left-1/2 flex -translate-x-1/2 items-center gap-1.5 px-3 py-1 text-sm font-semibold ${round}`}>
            {t('fast')}<FastForward className="size-4 fill-current" />
          </span>
        )}
        {hearts.map(({ key, x, y }) => (
          <span key={key} style={{ left: x, top: y }} className="absolute -translate-1/2">
            <BigHeart />
          </span>
        ))}
      </div>

      {state === 'failed' && (
        <div role="alert" className="absolute inset-x-6 top-1/3 flex flex-col items-center gap-3 text-center text-sm">
          <CircleAlert aria-hidden className="size-8" />
          {t('fileFailed')}
          <button type="button" onClick={retry} className={quietButton}>{t('retry')}</button>
        </div>
      )}

      <button type="button" aria-label={isMuted ? t('soundOn') : t('soundOff')} title={isMuted ? t('soundOn') : t('soundOff')} onClick={() => onMute(!isMuted)}
        className={`in-data-small:invisible absolute top-[max(0.75rem,env(safe-area-inset-top))] right-3 z-10 cursor-pointer p-2 hover:opacity-80 ${round}`}>
        {isMuted ? <VolumeX aria-hidden className="size-5" /> : <Volume2 aria-hidden className="size-5" />}
      </button>

      <div className="group absolute inset-x-0 bottom-0 z-10 flex h-4 items-end">
        <span aria-hidden className="h-0.5 w-full bg-text/30 transition-[height] group-hover:h-1.5 group-has-focus-visible:h-1.5">
          <span className="block h-full bg-text" style={{ width: `${time.all > 0 ? (time.now / time.all) * 100 : 0}%` }} />
        </span>
        <input type="range" aria-label={t('time')} aria-valuetext={t('seconds', { now: Math.floor(time.now), all: Math.round(time.all) })}
          min={0} max={time.all} step={0.1} value={time.now}
          onChange={(event) => {
            const now = Number(event.target.value);
            if (video.current) video.current.currentTime = now;
            setTime({ ...time, now });
          }}
          className="absolute inset-0 m-0 w-full cursor-pointer touch-none opacity-0" />
      </div>
    </>
  );
}
