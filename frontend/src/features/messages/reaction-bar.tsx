// The row of emojis above a message. "+" opens the big list. The browser closes it with Escape.
import { Plus } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { allEmojis, quickEmojis } from './emojis';

const EDGE = 8; // px between the row and the edge of the screen
const ROW = { width: 316, height: 54 };
const LIST = { width: 316, height: 280 };

type ReactionBarProps = {
  place: DOMRect; // where the message is on the screen
  isMine: boolean; // my messages are on the right, so the row is there too
  chosen?: string;
  onChoose: (emoji: string) => void;
  onClose: () => void;
};

export function ReactionBar({ place, isMine, chosen, onChoose, onClose }: ReactionBarProps) {
  const { t } = useTranslation('messages');
  const [isFull, setIsFull] = useState(false);
  const box = useRef<HTMLDialogElement>(null);
  const wasOutside = useRef(false);
  useEffect(() => {
    const dialog = box.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  const { width, height } = isFull ? LIST : ROW;
  const inside = (value: number, size: number, screen: number) => Math.max(EDGE, Math.min(value, screen - size - EDGE));
  const left = inside(isMine ? place.right - width : place.left, width, window.innerWidth);
  const top = inside(place.top - height - EDGE, height, window.innerHeight);
  const emoji = (one: string) => (
    <button key={one} type="button" aria-pressed={one === chosen} onClick={() => onChoose(one)}
      className="grid size-10 cursor-pointer place-items-center rounded-full text-2xl leading-none hover:bg-surface aria-pressed:bg-surface">
      {one}
    </button>
  );

  return (
    <dialog ref={box} aria-label={t('reactions.choose')} style={{ left, top, width, maxHeight: height }}
      onCancel={(event) => { event.preventDefault(); onClose(); }}
      // Both, the press and its end: the finger of the long press goes up when we are open already.
      onPointerDown={(event) => { wasOutside.current = event.target === box.current; }}
      onClick={(event) => { if (wasOutside.current && event.target === box.current) onClose(); }}
      className="m-0 max-w-[calc(100vw-1rem)] overflow-x-hidden overflow-y-auto rounded-3xl [scrollbar-width:thin] border border-border bg-bg p-0 text-text shadow-xl backdrop:bg-transparent">
      <div className={`flex justify-between p-1.5 ${isFull ? 'flex-wrap' : ''}`}>
        {(isFull ? allEmojis : quickEmojis).map(emoji)}
        {!isFull && (
          <button type="button" aria-label={t('reactions.more')} title={t('reactions.more')} onClick={() => setIsFull(true)}
            className="grid size-10 cursor-pointer place-items-center rounded-full hover:bg-surface">
            <Plus aria-hidden className="size-5" />
          </button>
        )}
      </div>
    </dialog>
  );
}
