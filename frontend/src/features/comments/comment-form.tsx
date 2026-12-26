// Writes a comment or a reply.
import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { textButton } from '../../shared/ui/button-style';
import { AttachedFiles } from '../messages/attached-files';
import { PhotoButton } from './comment-photo';
import { MAX_TEXT, useCommentDraft } from './use-comment-draft';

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
  const draft = useCommentDraft(postId, mainId, () => {
    onClose?.();
    onSent?.();
  });
  const { field, text, setText, length, isTooLong, showsCounter, isPending, failure } = draft;

  return (
    // fieldset: while the comment is on its way, nothing inside can be pressed or changed
    <fieldset disabled={isPending} className="flex min-w-0 flex-col gap-1.5 py-2 text-xs text-muted">
      <AttachedFiles list={draft.photos} />
      {/* The blue line under the field shows where you write, so the field has no frame of its own. */}
      <div className="flex items-end gap-3 border-b border-border pb-2 has-[textarea:focus]:border-accent">
        <textarea ref={field} rows={1} value={text} autoFocus={onClose !== undefined} onChange={(event) => setText(event.target.value)}
          aria-label={label} placeholder={onClose ? label : t('form.placeholder')} aria-invalid={isTooLong} aria-describedby={showsCounter ? counterId : undefined}
          className="max-h-30 min-h-6 min-w-0 flex-1 resize-none bg-transparent text-base text-text outline-none! placeholder:whitespace-nowrap placeholder:text-muted placeholder-shown:overflow-hidden disabled:text-muted" />
        <PhotoButton onChoose={draft.choosePhoto} className="-my-1" />
        <button type="button" disabled={!draft.canSend} onClick={draft.send}
          className="shrink-0 cursor-pointer py-0.5 text-sm font-semibold text-accent hover:opacity-70 disabled:cursor-default disabled:opacity-50">
          {isPending ? t('form.sending') : t('form.send')}
        </button>
      </div>
      {showsCounter && <p id={counterId} className={`text-right ${isTooLong ? 'font-bold' : ''}`}>{t('form.counter', { number: length, max: MAX_TEXT })}</p>}
      {isTooLong && <p role="alert">{t('form.tooLong')}</p>}
      {failure && <p role="alert">{t(`form.errors.${failure}`)}</p>}
      {onClose && <button type="button" onClick={onClose} className={`self-start ${textButton}`}>{t('cancel')}</button>}
    </fieldset>
  );
}
