// The form of a post. "New post", "New reel" and "Edit the post" use it.
// Computer: the files on the left, the author and the text on the right. Phone: one column.
import { ArrowLeft, CircleAlert } from 'lucide-react';
import { useId, useState, type DragEvent, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Avatar } from '../../shared/ui/avatar';
import { ConfirmDialog } from '../../shared/ui/confirm-dialog';
import { useMe } from '../auth/use-me';
import type { UploadItem } from '../media/use-upload-list';
import type { PostDraft } from './api';
import { countLetters } from './count-letters';
import { Problems } from './file-list';
import { PostFiles } from './post-files';
import { MAX_FILES, usePostFiles } from './use-post-files';

const MAX_CAPTION = 2200;

type PostFormProps = {
  title: string;
  caption?: string; // the text and the files that the post already has
  saved?: UploadItem[];
  isReel?: boolean; // only one video
  button: string;
  isSending: boolean; // also after a success, until the next page opens
  error: ReactNode; // why the last try failed
  onSend: (post: PostDraft) => void;
  onDiscard?: () => void; // a new post: throw everything away and begin again
  children?: ReactNode; // for example, "Cancel"
};

const hasFiles = ({ dataTransfer }: DragEvent) => [...dataTransfer.types].includes('Files');

export function PostForm({ title, caption = '', saved = [], isReel = false, button, isSending, error, onSend, onDiscard, children }: PostFormProps) {
  const { t } = useTranslation('post');
  const id = useId();
  const me = useMe();
  const [text, setText] = useState(caption);
  const [isOver, setIsOver] = useState(false); // a file is being dragged over the form
  const [isAsking, setIsAsking] = useState(false);
  const list = usePostFiles(saved, isReel);

  const { files } = list;
  const mediaIds = files.flatMap((file) => (file.state === 'ready' && file.media ? [file.media.id] : []));
  const isReady = files.length > 0 && files.length <= MAX_FILES && mediaIds.length === files.length;
  const length = countLetters(text);
  const isTooLong = length > MAX_CAPTION;
  // A new post begins with the files only. What is written already stays on the screen.
  const isEmpty = onDiscard !== undefined && files.length === 0 && text === '';

  function onDrop(event: DragEvent) {
    if (!hasFiles(event)) return;
    event.preventDefault(); // the browser would open the file instead of the site
    setIsOver(false);
    if (!isSending) list.add([...event.dataTransfer.files]);
  }

  return (
    // fieldset: while the post is on its way, nothing inside can be pressed or changed
    <fieldset disabled={isSending} aria-labelledby={`${id}-title`} onDrop={onDrop}
      onDragOver={(event) => { if (hasFiles(event)) { event.preventDefault(); setIsOver(!isSending); } }}
      onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setIsOver(false); }}
      className={`min-w-0 overflow-hidden rounded-xl border ${isOver ? 'border-accent bg-surface' : 'border-border'}`}>
      <div className="grid min-h-13 grid-cols-[1fr_auto_1fr] items-center gap-2 border-b border-border px-3">
        <span>
          {onDiscard && !isEmpty && (
            <button type="button" aria-label={t('form.back')} onClick={() => setIsAsking(true)} className="block cursor-pointer rounded-full p-1.5 hover:bg-surface">
              <ArrowLeft aria-hidden className="size-6" />
            </button>
          )}
        </span>
        <h1 id={`${id}-title`} className="text-center font-semibold">{title}</h1>
        {!isEmpty && (
          <button type="button" disabled={isSending || !isReady || isTooLong} onClick={() => onSend({ caption: text, mediaIds })}
            className="cursor-pointer justify-self-end rounded-lg px-2 py-1.5 text-right text-sm font-semibold text-accent hover:opacity-70 disabled:cursor-not-allowed disabled:text-muted disabled:hover:opacity-100">
            {button}
          </button>
        )}
      </div>

      <Problems {...list} isReel={isReel} />
      <div className={isEmpty ? '' : 'md:grid md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]'}>
        <PostFiles list={list} isReel={isReel} />
        {!isEmpty && (
          <div className="flex min-w-0 flex-col gap-3 border-t border-border p-4 md:border-t-0 md:border-l">
            {me && (
              <p className="flex items-center gap-3 text-sm font-semibold">
                <Avatar url={me.avatarUrl} className="size-8" />
                <span className="truncate">{me.username}</span>
              </p>
            )}
            {error && !isSending && <Problem>{error}</Problem>}
            <label htmlFor={id} className="sr-only">{t('form.caption')}</label>
            <textarea id={id} rows={8} value={text} onChange={(event) => setText(event.target.value)} placeholder={t('form.placeholder')}
              aria-invalid={isTooLong} aria-describedby={`${id}-counter`}
              className="w-full resize-none bg-transparent text-base placeholder:text-muted disabled:text-muted md:min-h-60" />
            <p id={`${id}-counter`} className={`text-right text-xs ${isTooLong ? 'font-bold' : 'text-muted'}`}>
              {t('form.counter', { number: length, max: MAX_CAPTION })}
            </p>
            {isTooLong && <Problem>{t('form.tooLong')}</Problem>}
            {children}
          </div>
        )}
      </div>
      {isAsking && (
        <ConfirmDialog title={t('creating.discard.title')} text={t('creating.discard.text')} yes={t('creating.discard.yes')}
          cancel={t('creating.discard.cancel')} close={t('creating.discard.close')} error={null} isPending={false}
          onYes={onDiscard!} onClose={() => setIsAsking(false)} />
      )}
    </fieldset>
  );
}

function Problem({ children }: { children: ReactNode }) {
  return (
    <div role="alert" className="flex items-center gap-2 text-sm">
      <CircleAlert aria-hidden className="size-5 shrink-0" />
      <div>{children}</div>
    </div>
  );
}
