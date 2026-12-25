// Writes a comment or a reply.
import { useId, useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { textButton } from '../../shared/ui/button-style';
import { isStatus } from '../post/api';
import { countLetters } from '../post/count-letters';
import { useAddComment } from './api';

const MAX_TEXT = 500;
const COUNTER_FROM = MAX_TEXT - 50; // the counter appears when 50 letters are left

type CommentFormProps = {
  postId: string;
  mainId: string | null; // the comment that gets the reply
  label: string;
  onClose?: () => void; // only for a reply: hides the form
  onSent?: () => void;
};

export function CommentForm({ postId, mainId, label, onClose, onSent }: CommentFormProps) {
  const { t } = useTranslation('comments');
  const counterId = useId();
  const field = useRef<HTMLTextAreaElement>(null);
  const [text, setText] = useState('');
  const { send, isPending, error } = useAddComment(postId, mainId);
  const length = countLetters(text);
  const isTooLong = length > MAX_TEXT;
  const showsCounter = length >= COUNTER_FROM;

  // One line at first. The field grows with the text. In a window that is not shown yet
  // the height is 0, then min-h-6 keeps the one line.
  useLayoutEffect(() => {
    const { style } = field.current!;
    style.height = 'auto'; // without this it never gets smaller
    style.height = `${field.current!.scrollHeight}px`;
  }, [text]);

  function onAdded() {
    setText('');
    onClose?.();
    onSent?.();
  }

  return (
    // fieldset: while the comment is on its way, nothing inside can be pressed or changed
    <fieldset disabled={isPending} className="flex min-w-0 flex-col gap-1.5 py-2 text-xs text-muted">
      {/* The blue line under the field shows where you write, so the field has no frame of its own. */}
      <div className="flex items-end gap-3 border-b border-border pb-2 has-[textarea:focus]:border-accent">
        <textarea ref={field} rows={1} value={text} autoFocus={onClose !== undefined} onChange={(event) => setText(event.target.value)}
          aria-label={label} placeholder={onClose ? label : t('form.placeholder')} aria-invalid={isTooLong} aria-describedby={showsCounter ? counterId : undefined}
          className="max-h-30 min-h-6 min-w-0 flex-1 resize-none bg-transparent text-base text-text outline-none! placeholder:whitespace-nowrap placeholder:text-muted placeholder-shown:overflow-hidden disabled:text-muted" />
        <button type="button" disabled={length === 0 || isTooLong} onClick={() => send(text, onAdded)}
          className="shrink-0 cursor-pointer py-0.5 text-sm font-semibold text-accent hover:opacity-70 disabled:cursor-default disabled:opacity-50">
          {isPending ? t('form.sending') : t('form.send')}
        </button>
      </div>
      {showsCounter && <p id={counterId} className={`text-right ${isTooLong ? 'font-bold' : ''}`}>{t('form.counter', { number: length, max: MAX_TEXT })}</p>}
      {isTooLong && <p role="alert">{t('form.tooLong')}</p>}
      {error && !isPending && <p role="alert">{t(`form.errors.${reasonOf(error)}`)}</p>}
      {onClose && <button type="button" onClick={onClose} className={`self-start ${textButton}`}>{t('cancel')}</button>}
    </fieldset>
  );
}

/** Why was the comment not written? Every reason has its own text. */
function reasonOf(error: Error): 'noAnswer' | 'gone' | 'failed' {
  if (isStatus(error, 0)) return 'noAnswer';
  return isStatus(error, 404) ? 'gone' : 'failed';
}
