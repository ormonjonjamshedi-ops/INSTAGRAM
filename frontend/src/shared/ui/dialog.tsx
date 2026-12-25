// A window over the page. The browser itself keeps the keyboard inside it and closes it with Escape.
import { X } from 'lucide-react';
import { useEffect, useId, useRef, type ReactNode } from 'react';

type DialogProps = { title: string; close: string; onClose: () => void; children: ReactNode };

/** `close` is the name of the round button with a cross. */
export function Dialog({ title, close, onClose, children }: DialogProps) {
  const titleId = useId();
  const box = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = box.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  return (
    <dialog ref={box} aria-labelledby={titleId}
      onCancel={(event) => { event.preventDefault(); onClose(); }} // Escape
      onClick={(event) => { if (event.target === box.current) onClose(); }} // a click outside the window
      className="m-auto w-[min(28rem,calc(100vw-2rem))] rounded-2xl border border-border bg-bg p-0 text-text shadow-xl backdrop:backdrop-brightness-50">
      <div className="flex max-h-[80dvh] flex-col">
        <header className="flex items-center border-b border-border p-3">
          <h2 id={titleId} className="flex-1 pl-9 text-center font-semibold">{title}</h2>
          <button type="button" aria-label={close} title={close} onClick={onClose} className="cursor-pointer rounded-full p-1.5 hover:bg-surface">
            <X aria-hidden className="size-6" />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  );
}
