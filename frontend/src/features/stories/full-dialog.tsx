// A window over the whole page. The browser itself keeps the keyboard inside and gives the focus back at the end.
import { useLayoutEffect, useRef, type ReactNode } from 'react';

type FullDialogProps = {
  label: string;
  onClose: () => void; // the Escape key
  children: ReactNode;
};

export function FullDialog({ label, onClose, children }: FullDialogProps) {
  const dialog = useRef<HTMLDialogElement>(null);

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
    <dialog ref={dialog} aria-label={label} tabIndex={-1}
      onCancel={(event) => {
        if (event.target !== event.currentTarget) return; // the window for choosing a file was closed, not this one
        event.preventDefault();
        onClose();
      }}
      // A browser may close the window without asking us.
      onClose={(event) => { if (!event.currentTarget.open) onClose(); }}
      className="m-0 h-dvh max-h-none w-full max-w-none bg-bg text-text outline-none">
      {children}
    </dialog>
  );
}
