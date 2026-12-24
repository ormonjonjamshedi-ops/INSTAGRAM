// "Delete it?" with two buttons. A post and a comment both use it.
import { Trash2 } from 'lucide-react';
import type { ReactNode } from 'react';
import { mainButton, quietButton } from '../../shared/ui/button-style';

type DeleteQuestionProps = {
  question: string;
  yes: string;
  cancel: string;
  error: ReactNode; // why the last try failed
  isPending: boolean;
  onYes: () => void;
  onCancel: () => void;
};

export function DeleteQuestion({ question, yes, cancel, error, isPending, onYes, onCancel }: DeleteQuestionProps) {
  return (
    <div className="flex gap-3 rounded-xl border border-border p-4 text-sm text-text">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-surface">
        <Trash2 aria-hidden className="size-4" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="mb-4">{question}</p>
        {error && <p role="alert" className="mb-4 font-semibold">{error}</p>}
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={isPending} onClick={onYes} className={mainButton}>{yes}</button>
          <button type="button" disabled={isPending} onClick={onCancel} className={quietButton}>{cancel}</button>
        </div>
      </div>
    </div>
  );
}
