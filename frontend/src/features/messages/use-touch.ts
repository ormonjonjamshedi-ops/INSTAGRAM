// Two quick presses and a long press on a message.
import { useEffect, useRef, type MouseEvent, type PointerEvent } from 'react';

const SECOND_PRESS = 250; // ms: how long we wait for it
const LONG_PRESS = 450;
const SHAKE = 10; // px: a finger never stands quite still

type Touch = {
  onDouble?: () => void; // not every message has it
  onLong: () => void;
};

/** Put the result on the element around the message. */
export function useTouch({ onDouble, onLong }: Touch) {
  const single = useRef<ReturnType<typeof setTimeout>>(undefined); // it runs while we wait for the second press
  const long = useRef<ReturnType<typeof setTimeout>>(undefined);
  const start = useRef({ x: 0, y: 0, isFinger: false, wasLong: false });
  useEffect(() => () => {
    clearTimeout(single.current);
    clearTimeout(long.current);
  }, []);

  const stopLong = () => clearTimeout(long.current);

  return {
    onPointerDown({ clientX: x, clientY: y, pointerType }: PointerEvent) {
      const isFinger = pointerType === 'touch';
      start.current = { x, y, isFinger, wasLong: false };
      stopLong();
      if (!isFinger) return;
      long.current = setTimeout(() => {
        start.current.wasLong = true;
        onLong();
      }, LONG_PRESS);
    },
    onPointerMove({ clientX, clientY }: PointerEvent) {
      if (Math.hypot(clientX - start.current.x, clientY - start.current.y) > SHAKE) stopLong(); // it is scrolling
    },
    onPointerUp: stopLong,
    onPointerCancel: stopLong,
    onContextMenu(event: MouseEvent) {
      if (start.current.isFinger) event.preventDefault(); // the menu of the phone would cover ours
    },
    onClickCapture(event: MouseEvent) {
      if (start.current.wasLong) { // the finger goes up after a long press: open nothing
        start.current.wasLong = false;
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      // detail 0 = the keyboard. With Ctrl or Shift the browser opens the link in its own way.
      if (!onDouble || event.detail === 0 || event.ctrlKey || event.metaKey || event.shiftKey) return;
      const link = (event.target as Element).closest('a');
      event.preventDefault();
      if (single.current !== undefined) {
        clearTimeout(single.current);
        single.current = undefined;
        window.getSelection()?.removeAllRanges(); // two presses also choose a word
        onDouble();
        return;
      }
      single.current = setTimeout(() => {
        single.current = undefined;
        if (link) window.open(link.href, '_blank', 'noreferrer');
      }, SECOND_PRESS);
    },
  };
}
