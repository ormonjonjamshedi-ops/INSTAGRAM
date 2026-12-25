// Writes a comment or a reply under a reel: quick emojis, my photo and a round field.
import { ArrowUp, X } from 'lucide-react';
import { useEffect, useId } from 'react';
import { useTranslation } from 'react-i18next';
import { Avatar } from '../../shared/ui/avatar';
import { useMe } from '../auth/use-me';
import { AttachedFiles } from '../messages/attached-files';
import type { CommentView } from './api';
import { PhotoButton } from './comment-photo';
import { MAX_TEXT, useCommentDraft } from './use-comment-draft';

const emojis = ['❤️', '🙌', '🔥', '👏', '😢', '😍', '😮', '😂'];

export type Answered = { target: CommentView; mainId: string };

type ReelCommentFormProps = {
  postId: string;
  answered: Answered | null; // null: a comment of the reel itself
  onCancelAnswer: () => void;
  onSent: () => void;
};

export function ReelCommentForm({ postId, answered, onCancelAnswer, onSent }: ReelCommentFormProps) {
  const { t } = useTranslation('comments');
  const me = useMe();
  const counterId = useId();
  const draft = useCommentDraft(postId, answered?.mainId ?? null, onSent);
  const { field, text, setText, length, isTooLong, showsCounter, isPending, failure } = draft;
  const answerTo = answered && t('form.replyTo', { name: answered.target.author.username });

  useEffect(() => {
    if (answered) field.current!.focus();
  }, [answered, field]);

  /** Puts the emoji where the person writes. */
  function addEmoji(emoji: string) {
    const { selectionStart, selectionEnd } = field.current!;
    setText(text.slice(0, selectionStart) + emoji + text.slice(selectionEnd));
  }

  return (
    // fieldset: while the comment is on its way, nothing inside can be pressed or changed
    <fieldset disabled={isPending} className="min-w-0 px-3 pt-1 pb-[max(0.75rem,env(safe-area-inset-bottom))] text-xs text-muted">
      <div className="flex justify-between">
        {emojis.map((emoji) => (
          <button key={emoji} type="button" onClick={() => addEmoji(emoji)} className="cursor-pointer p-1.5 text-2xl hover:opacity-70">{emoji}</button>
        ))}
      </div>
      {answerTo && (
        <p className="flex items-center justify-between py-1 pl-2">
          <span className="truncate">{answerTo}</span>
          <button type="button" aria-label={t('cancel')} title={t('cancel')} onClick={onCancelAnswer} className="cursor-pointer p-1.5 hover:opacity-70">
            <X aria-hidden className="size-4" />
          </button>
        </p>
      )}
      <AttachedFiles list={draft.photos} />
      <div className="flex items-end gap-3 pt-1">
        <Avatar url={me?.avatarUrl} className="size-10" />
        <div className="flex min-w-0 flex-1 items-end rounded-3xl border border-border py-1 pr-1 pl-4 has-[textarea:focus]:border-muted">
          <textarea ref={field} rows={1} value={text} onChange={(event) => setText(event.target.value)}
            aria-label={answerTo ?? t('form.label')} placeholder={t('form.reelPlaceholder')} aria-invalid={isTooLong} aria-describedby={showsCounter ? counterId : undefined}
            className="my-1 max-h-30 min-h-6 min-w-0 flex-1 resize-none bg-transparent text-base text-text outline-none! placeholder:whitespace-nowrap placeholder:text-muted placeholder-shown:overflow-hidden disabled:text-muted" />
          <PhotoButton onChoose={draft.choosePhoto} />
          {!draft.isEmpty && (
            <button type="button" disabled={!draft.canSend} onClick={draft.send} aria-label={isPending ? t('form.sending') : t('form.send')} title={t('form.send')}
              className="ml-1 shrink-0 cursor-pointer rounded-full bg-accent px-3 py-1.5 text-on-accent hover:opacity-80 disabled:cursor-default disabled:opacity-50">
              <ArrowUp aria-hidden className="size-5" />
            </button>
          )}
        </div>
      </div>
      {showsCounter && <p id={counterId} className={`pt-1 text-right ${isTooLong ? 'font-bold' : ''}`}>{t('form.counter', { number: length, max: MAX_TEXT })}</p>}
      {isTooLong && <p role="alert" className="pt-1">{t('form.tooLong')}</p>}
      {failure && <p role="alert" className="pt-1">{t(`form.errors.${failure}`)}</p>}
    </fieldset>
  );
}
