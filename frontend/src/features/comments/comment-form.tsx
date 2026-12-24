// Writes a comment or a reply.
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { mainButton, quietButton } from '../../shared/ui/button-style';
import { isStatus } from '../post/api';
import { countLetters } from '../post/count-letters';
import { useAddComment } from './api';

const MAX_TEXT = 500;

type CommentFormProps = {
  postId: string;
  mainId: string | null; // the comment that gets the reply
  label: string;
  onClose?: () => void; // only for a reply: hides the form
};

export function CommentForm({ postId, mainId, label, onClose }: CommentFormProps) {
  const { t } = useTranslation('comments');
  const id = useId();
  const [text, setText] = useState('');
  const { send, isPending, error } = useAddComment(postId, mainId);
  const length = countLetters(text);
  const isTooLong = length > MAX_TEXT;

  function onAdded() {
    setText('');
    onClose?.();
  }

  return (
    // fieldset: while the comment is on its way, nothing inside can be pressed or changed
    <fieldset disabled={isPending} className="flex min-w-0 flex-col gap-2 py-2">
      <label htmlFor={id} className="text-xs font-semibold text-muted">{label}</label>
      <textarea id={id} rows={2} value={text} autoFocus={onClose !== undefined} onChange={(event) => setText(event.target.value)}
        aria-invalid={isTooLong} aria-describedby={`${id}-counter`}
        className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-base disabled:text-muted" />
      <div className="flex flex-wrap items-center gap-3">
        <p id={`${id}-counter`} className={`mr-auto text-xs ${isTooLong ? 'font-bold' : 'text-muted'}`}>
          {t('form.counter', { number: length, max: MAX_TEXT })}
        </p>
        {onClose && <button type="button" onClick={onClose} className={quietButton}>{t('cancel')}</button>}
        <button type="button" disabled={length === 0 || isTooLong} onClick={() => send(text, onAdded)} className={mainButton}>
          {isPending ? t('form.sending') : t('form.send')}
        </button>
      </div>
      {isTooLong && <p role="alert" className="text-sm">{t('form.tooLong')}</p>}
      {error && !isPending && <p role="alert" className="text-sm">{t(`form.errors.${reasonOf(error)}`)}</p>}
    </fieldset>
  );
}

/** Why was the comment not written? Every reason has its own text. */
function reasonOf(error: Error): 'noAnswer' | 'gone' | 'failed' {
  if (isStatus(error, 0)) return 'noAnswer';
  return isStatus(error, 404) ? 'gone' : 'failed';
}
