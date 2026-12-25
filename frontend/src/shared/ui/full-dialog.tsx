// A window over the page: over all of it, or smaller with its own `className`. The browser itself keeps the keyboard inside and gives the focus back at the end.
import { useLayoutEffect, useRef, type CSSProperties, type ReactNode } from 'react';

type FullDialogProps = {
  label: string;
  onClose: () => void; // the Escape key
  children: ReactNode;
  className?: string; // the size and the place
  style?: CSSProperties; // only for sizes that are measured
  closesOutside?: boolean; // does a press beside the window close it?
};

export function FullDialog({ label, onClose, children, className = 'm-0 h-dvh w-full', style, closesOutside = false }: FullDialogProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const isPressedOutside = useRef(false);

  useLayoutEffect(() => {
    const element = dialog.current!;
    element.showModal();
    element.focus(); // not the first button: Space must not press "close"
    document.body.style.overflow = 'hidden'; // the page under the window does not move
    return () => {
      element.close();
      document.body.style.overflow = '';
    };
  }, []);

  return (
    <dialog ref={dialog} aria-label={label} tabIndex={-1} style={style}
      onCancel={(event) => {
        if (event.target !== event.currentTarget) return; // the window for choosing a file was closed, not this one
        event.preventDefault();
        onClose();
      }}
      // A browser may close the window without asking us.
      onClose={(event) => { if (!event.currentTarget.open) onClose(); }}
      // The dark place around the window belongs to <dialog> itself, everything else is inside it.
      // The press must begin there too: a person who selects text may release the mouse outside.
      onMouseDown={(event) => { isPressedOutside.current = event.target === event.currentTarget; }}
      onClick={(event) => { if (closesOutside && isPressedOutside.current && event.target === event.currentTarget) onClose(); }}
      className={`max-h-none max-w-none bg-bg text-text outline-none ${className}`}>
      {children}
    </dialog>
  );
}
