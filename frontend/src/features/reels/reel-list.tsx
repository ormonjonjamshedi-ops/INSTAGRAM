// The column of reels. One movement of a finger, the wheel or a key moves by exactly one reel.
import { useQueryClient } from '@tanstack/react-query';
import { ChevronDown, ChevronUp, CircleCheck, LoaderCircle } from 'lucide-react';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { quietButton } from '../../shared/ui/button-style';
import type { PostView } from '../post/api';
import type { ReelTab, ReelView } from './api';
import { interestIn, type Marks } from './interests';
import type { Playback } from './playback';
import { Reel } from './reel';

const LOAD_BEFORE = 3; // so many reels before the end we ask for the next part
const WHEEL_PAUSE = 150; // ms without the wheel: the movement is over
const WHEEL_LONGEST = 900; // ms: whoever turns the wheel without a pause goes on

type ReelListProps = {
  reels: ReelView[];
  place: ReelTab | null; // remember the place under this name
  loadedAt: number;
  isMuted: boolean;
  onMute: (isMuted: boolean) => void;
  playback: Playback;
  onPlayback: (playback: Playback) => void;
  linkId: string | undefined; // the reel of the address
  marks: Marks;
  onMark: (post: PostView, isGood: boolean | null, seen: string[]) => void; // null takes the mark back
  hasMore: boolean;
  isLoadingMore: boolean;
  hasFailed: boolean;
  onMore: () => void;
};

export function ReelList({ reels, place, loadedAt, isMuted, onMute, playback, onPlayback, linkId, marks, onMark, hasMore, isLoadingMore, hasFailed, onMore }: ReelListProps) {
  const { t } = useTranslation('reels');
  const column = useRef<HTMLDivElement>(null);
  // Where the person stopped in this tab, for coming back from a profile. It lives as long as the list itself.
  const client = useQueryClient();
  const [current, setCurrent] = useState(() => {
    const oldId = place && client.getQueryData<string>(['reels', 'place', place]);
    return Math.max(0, reels.findIndex((reel) => reel.post.id === oldId));
  });
  const last = reels.length; // the place after the last reel: "that is all", loading or an error

  // Come back to the old place without a movement.
  const startAt = useRef(current);
  useLayoutEffect(() => {
    column.current!.scrollTop = startAt.current * column.current!.clientHeight;
  }, []);

  // A turned phone has another height: stay on the same reel.
  const now = useRef(current);
  useEffect(() => { now.current = current; });
  useEffect(() => {
    const stay = () => { column.current!.scrollTop = now.current * column.current!.clientHeight; };
    window.addEventListener('resize', stay);
    return () => window.removeEventListener('resize', stay);
  }, []);

  // A hidden reel has left the list, or has come back: the browser must not follow its neighbour.
  useLayoutEffect(() => {
    column.current!.scrollTop = now.current * column.current!.clientHeight;
  }, [marks]);

  const currentId = reels[current]?.post.id;
  useEffect(() => {
    if (place && currentId) client.setQueryData(['reels', 'place', place], currentId);
  }, [client, place, currentId]);

  const more = useRef(onMore);
  useEffect(() => { more.current = onMore; });
  const needsMore = hasMore && !isLoadingMore && !hasFailed && current >= reels.length - LOAD_BEFORE;
  useEffect(() => {
    if (needsMore) more.current();
  }, [needsMore]);

  function onScroll() {
    const { scrollTop, clientHeight } = column.current!;
    if (clientHeight > 0) setCurrent(Math.min(last, Math.round(scrollTop / clientHeight)));
  }

  const go = useCallback((step: 1 | -1) => {
    const next = now.current + step;
    if (next < 0 || next > last) return;
    now.current = next; // two quick presses are two steps
    setCurrent(next);
    const isCalm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    column.current!.scrollTo({ top: next * column.current!.clientHeight, behavior: isCalm ? 'instant' : 'smooth' });
  }, [last]);

  // The keys work at once, without a press on the page first. A window above the reels has its own keys.
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
      const target = event.target as Element;
      if (target.closest('dialog, input, textarea, [contenteditable]')) return;
      if (event.key === 'ArrowDown' || event.key === 'PageDown') go(1);
      else if (event.key === 'ArrowUp' || event.key === 'PageUp') go(-1);
      else return;
      event.preventDefault();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [go]);

  // A touchpad sends many small events for one movement, so after a step we wait until it is quiet.
  useEffect(() => {
    const element = column.current!;
    let steppedAt = 0;
    let lastEventAt = 0;
    function onWheel(event: WheelEvent) {
      if (event.ctrlKey || (event.target as Element).closest('[data-scrolls]')) return; // zoom, or a long text
      event.preventDefault();
      const time = event.timeStamp;
      const isSameMovement = time - lastEventAt < WHEEL_PAUSE && time - steppedAt < WHEEL_LONGEST;
      lastEventAt = time;
      if (isSameMovement || Math.abs(event.deltaY) < 4) return;
      steppedAt = time;
      go(event.deltaY > 0 ? 1 : -1);
    }
    element.addEventListener('wheel', onWheel, { passive: false }); // React cannot stop the wheel
    return () => element.removeEventListener('wheel', onWheel);
  }, [go]);

  const idsUpTo = (index: number) => reels.slice(0, index + 1).map((reel) => reel.post.id);
  const arrow = 'cursor-pointer rounded-full bg-surface p-3 hover:opacity-70 disabled:cursor-default disabled:opacity-30';
  return (
    <>
      <div ref={column} onScroll={onScroll} className="h-full snap-y snap-mandatory overflow-y-auto overscroll-contain [scrollbar-width:none]">
        {reels.map((reel, index) => (
          <div key={reel.post.id} className="h-full snap-start snap-always">
            {/* Only the neighbours are on the page: a hundred videos at once would stop the browser. */}
            {Math.abs(index - current) <= 1 && (
              <Reel reel={reel} loadedAt={loadedAt} isCurrent={index === current} isMuted={isMuted} onMute={onMute}
                playback={playback} onPlayback={onPlayback} onEnd={() => go(1)}
                interest={{
                  isMarked: marks[reel.post.id]?.isGood === true,
                  isWanted: interestIn(marks, reel.post) > 0,
                  isFromLink: reel.post.id === linkId,
                  onInterested: () => onMark(reel.post, marks[reel.post.id]?.isGood ? null : true, idsUpTo(index)),
                  onNotInterested: () => onMark(reel.post, false, idsUpTo(index)),
                }} />
            )}
          </div>
        ))}
        <div className="flex h-full snap-start snap-always flex-col items-center justify-center gap-4 px-6 text-center">
          {hasFailed && (
            <div role="alert" className="flex flex-col items-center gap-3">
              {t('failed')}
              <button type="button" className={quietButton} onClick={onMore}>{t('retry')}</button>
            </div>
          )}
          {!hasFailed && (hasMore || isLoadingMore) && (
            <p role="status"><LoaderCircle aria-hidden className="size-8 animate-spin text-muted" /><span className="sr-only">{t('loading')}</span></p>
          )}
          {!hasFailed && !hasMore && !isLoadingMore && (
            <p className="flex flex-col items-center gap-3 font-semibold"><CircleCheck aria-hidden className="size-12" strokeWidth={1.25} />{t('end')}</p>
          )}
        </div>
      </div>
      <div className="absolute top-1/2 right-4 hidden -translate-y-1/2 flex-col gap-3 md:flex">
        <button type="button" aria-label={t('previous')} title={t('previous')} disabled={current === 0} onClick={() => go(-1)} className={arrow}>
          <ChevronUp aria-hidden className="size-6" />
        </button>
        <button type="button" aria-label={t('next')} title={t('next')} disabled={current === last} onClick={() => go(1)} className={arrow}>
          <ChevronDown aria-hidden className="size-6" />
        </button>
      </div>
    </>
  );
}
