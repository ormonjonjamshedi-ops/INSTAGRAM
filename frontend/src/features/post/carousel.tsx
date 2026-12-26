// The files of a post. Only the open file is on the page, so a video stops when you leave it.
// Two presses on a file: like.
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useRef, useState, type KeyboardEvent, type MouseEvent, type TouchEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { BigHeart } from '../likes/heart-button';
import type { PostFile } from './api';

const MIN_SWIPE = 50; // px
const VIDEO_CONTROLS = 70; // px, the height of the player's buttons at the bottom of a video
const SECOND_PRESS = 300; // ms
const HEART_TIME = 900; // ms

const isOnControls = (target: EventTarget, y: number) =>
  target instanceof HTMLVideoElement && target.getBoundingClientRect().bottom - y < VIDEO_CONTROLS;

export function Carousel({ files, onLike }: { files: PostFile[]; onLike?: () => void }) {
  const { t } = useTranslation('post');
  const [index, setIndex] = useState(0);
  const frame = useRef<HTMLDivElement>(null);
  const lastPress = useRef(-Infinity);
  const [heart, setHeart] = useState<{ key: number; x: number; y: number } | null>(null);
  const touchStart = useRef<{ x: number; y: number } | null>(null);

  const total = files.length;
  const current = Math.min(index, total - 1); // the post may have fewer files after an edit
  const file = files[current];
  if (!file) return null;

  function go(step: 1 | -1) {
    const next = current + step;
    if (next < 0 || next >= total) return;
    setIndex(next);
    frame.current?.focus(); // the pressed button may disappear, the keyboard must still work
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.target instanceof HTMLVideoElement) return; // there the arrows move the video
    if (event.key === 'ArrowLeft') go(-1);
    if (event.key === 'ArrowRight') go(1);
  }

  function onTouchStart({ target, touches }: TouchEvent) {
    const finger = touches[0]!;
    // Two fingers make the picture bigger, that is not a swipe.
    touchStart.current = touches.length > 1 || isOnControls(target, finger.clientY) ? null : { x: finger.clientX, y: finger.clientY };
  }

  function onTouchEnd({ changedTouches }: TouchEvent) {
    const start = touchStart.current;
    touchStart.current = null;
    if (!start) return;
    const x = changedTouches[0]!.clientX - start.x;
    const y = changedTouches[0]!.clientY - start.y;
    if (Math.abs(x) > MIN_SWIPE && Math.abs(x) > Math.abs(y)) go(x < 0 ? 1 : -1);
  }

  function onClick({ target, currentTarget, clientX, clientY, timeStamp }: MouseEvent) {
    if (!onLike || (target as Element).closest('button') || isOnControls(target, clientY)) {
      lastPress.current = -Infinity;
      return;
    }
    if (timeStamp - lastPress.current > SECOND_PRESS) {
      lastPress.current = timeStamp;
      return;
    }
    lastPress.current = -Infinity; // the third press begins again
    const box = currentTarget.getBoundingClientRect();
    const next = { key: timeStamp, x: clientX - box.left, y: clientY - box.top };
    setHeart(next);
    setTimeout(() => setHeart((now) => (now === next ? null : now)), HEART_TIME);
    onLike();
  }

  const name = { number: current + 1, total };
  // The first file gives the shape of the frame, so the page does not jump. Not too high and not too wide.
  const ratio = Math.min(1.91, Math.max(0.8, files[0]!.width / files[0]!.height));
  const arrow = 'absolute top-1/2 -translate-y-1/2 cursor-pointer rounded-full bg-bg p-1.5 text-text hover:opacity-70';

  return (
    <div ref={frame} role="group" aria-label={t('files')} tabIndex={total > 1 ? 0 : undefined}
      onKeyDown={onKeyDown} onClick={onClick} onTouchStart={onTouchStart} onTouchEnd={onTouchEnd} style={{ aspectRatio: ratio }}
      className="relative w-full touch-pan-y touch-pinch-zoom overflow-hidden rounded-lg border border-border bg-surface">
      {/* key: a new file is a new element, so the old picture is not seen while the new one loads */}
      {file.kind === 'IMAGE'
        ? <img key={file.id} src={file.url} alt={t('photo', name)} className="size-full object-contain" />
        : <video key={file.id} src={file.url} aria-label={t('video', name)} controls playsInline preload="metadata" className="size-full object-contain" />}
      {heart && (
        <span key={heart.key} aria-hidden style={{ left: heart.x, top: heart.y }} className="pointer-events-none absolute -translate-1/2"><BigHeart /></span>
      )}
      {total > 1 && (
        <>
          <p role="status" className="absolute top-3 right-3 rounded-full bg-bg px-2.5 py-1 text-xs">{t('position', name)}</p>
          {current > 0 && (
            <button type="button" aria-label={t('previous')} onClick={() => go(-1)} className={`left-2 ${arrow}`}>
              <ChevronLeft aria-hidden className="size-5" />
            </button>
          )}
          {current < total - 1 && (
            <button type="button" aria-label={t('next')} onClick={() => go(1)} className={`right-2 ${arrow}`}>
              <ChevronRight aria-hidden className="size-5" />
            </button>
          )}
        </>
      )}
    </div>
  );
}
