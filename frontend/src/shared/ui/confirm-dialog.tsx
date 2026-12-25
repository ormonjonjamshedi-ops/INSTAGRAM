// "Are you sure?" in a window. Nothing happens before the press on `yes`.
import type { ReactNode } from 'react';
import { mainButton, quietButton } from './button-style';
import { Dialog } from './dialog';

type ConfirmDialogProps = {
  title: string;
  text: string;
  yes: string;
  cancel: string;
  close: string; // the name of the round button with a cross
  error: ReactNode; // why the last try failed
  isPending: boolean;
  onYes: () => void;
  onClose: () => void;
};

export function ConfirmDialog({ title, text, yes, cancel, close, error, isPending, onYes, onClose }: ConfirmDialogProps) {
  return (
    <Dialog title={title} close={close} onClose={onClose}>
      <div className="flex flex-col gap-4 overflow-y-auto p-4 text-sm">
        <p className="text-muted">{text}</p>
        {error && <p role="alert" className="font-semibold">{error}</p>}
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" disabled={isPending} onClick={onClose} className={quietButton}>{cancel}</button>
          <button type="button" disabled={isPending} onClick={onYes} className={mainButton}>{yes}</button>
        </div>
      </div>
    </Dialog>
  );
}
