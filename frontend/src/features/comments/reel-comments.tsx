// The comments of a reel: a dark sheet from the bottom. The video stays above it, small.
import { useLayoutEffect, useRef, useState, type PointerEvent, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { FullDialog } from '../../shared/ui/full-dialog';
import type { PostView } from '../post/api';
import { useStoryRow } from '../stories/api';
import { CommentList, useMainComments } from './comment-list';
import { ReelCommentForm, type Answered } from './reel-comment-form';
import { ReelLookContext } from './reel-look';

const CLOSE_AFTER = 80; // px: whoever pulls the handle further down closes the sheet
const PRESS = 5; // px: a smaller movement is a press

// On a computer the sheet stands on the lower edge of the reel, which has 1rem below it.
const place = 'dark-sheet mt-auto mr-0 mb-0 h-[60dvh] overflow-hidden rounded-t-3xl motion-safe:animate-sheet backdrop:bg-transparent md:mb-4 md:rounded-b-xl';

type ReelCommentsProps = {
  post: PostView;
  frame: RefObject<HTMLElement | null>; // the reel: the sheet is as wide as it
  onClose: () => void;
};

export function ReelComments({ post, frame, onClose }: ReelCommentsProps) {
  const { t } = useTranslation('comments');
  const main = useMainComments(post.id);
  const list = useRef<HTMLDivElement>(null);
  const [answered, setAnswered] = useState<Answered | null>(null);
  const { data: groups = [] } = useStoryRow(); // without them the photos simply have no rings
  const rings = new Map(groups.filter((group) => group.stories.length > 0)
    .map(({ author, isMe, hasUnseen }) => [author.id, isMe || hasUnseen ? 'new' : 'seen'] as const));
  const side = useSideOf(frame);
  const handle = useHandle(onClose);

  function onSent() {
    if (!answered) list.current!.scrollTop = 0; // my new comment is the first one
    setAnswered(null);
  }

  return (
    <FullDialog label={t('title', { number: post.counts.comments })} onClose={onClose} closesOutside className={place}
      style={{ ...side, transform: handle.pulled > 0 ? `translateY(${handle.pulled}px)` : undefined }}>
      <div className="flex h-full flex-col">
        <button type="button" aria-label={t('close')} title={t('close')} {...handle.events} className="flex w-full shrink-0 cursor-pointer touch-none justify-center pt-3 pb-2">
          <span aria-hidden className="h-1 w-10 rounded-full bg-muted" />
        </button>
        <ReelLookContext value={{ authorId: post.author.id, rings, onAnswer: (target, mainId) => setAnswered({ target, mainId }) }}>
          <div ref={list} className="flex-1 overflow-y-auto overscroll-contain px-3 pb-3">
            <CommentList postId={post.id} main={main} />
          </div>
        </ReelLookContext>
        {main.canReact && <ReelCommentForm postId={post.id} answered={answered} onCancelAnswer={() => setAnswered(null)} onSent={onSent} />}
      </div>
    </FullDialog>
  );
}

/** The left edge and the width of the reel, also after the window of the browser has changed. */
function useSideOf(frame: RefObject<HTMLElement | null>) {
  const [side, setSide] = useState({ marginLeft: 0, width: 0 });
  useLayoutEffect(() => {
    function measure() {
      const { left, width } = frame.current!.getBoundingClientRect();
      setSide({ marginLeft: left, width });
    }
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [frame]);
  return side;
}

/** The small handle: a press closes the sheet, pulling it down too. `pulled` is how far it is now. */
function useHandle(onClose: () => void) {
  const start = useRef<number | null>(null);
  const wasPulled = useRef(false);
  const [pulled, setPulled] = useState(0);

  function onPointerDown(event: PointerEvent<HTMLButtonElement>) {
    event.currentTarget.setPointerCapture(event.pointerId); // the finger may leave the handle
    start.current = event.clientY;
    wasPulled.current = false;
  }
  function onPointerMove({ clientY }: PointerEvent) {
    if (start.current === null) return;
    const way = Math.max(0, clientY - start.current);
    if (way > PRESS) wasPulled.current = true;
    setPulled(way);
  }
  function onPointerUp() {
    if (start.current !== null && pulled > CLOSE_AFTER) onClose();
    onPointerCancel();
  }
  function onPointerCancel() {
    start.current = null;
    setPulled(0);
  }
  const onClick = () => { if (!wasPulled.current) onClose(); };
  return { pulled, events: { onPointerDown, onPointerMove, onPointerUp, onPointerCancel, onClick } };
}
