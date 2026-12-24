// The form of a post. "New post" and "Edit the post" both use it.
import { CircleAlert } from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { mainButton } from '../../shared/ui/button-style';
import type { UploadItem } from '../media/use-upload-list';
import type { PostDraft } from './api';
import { FileList } from './file-list';
import { MAX_FILES, usePostFiles } from './use-post-files';

const MAX_CAPTION = 2200;

type PostFormProps = {
  title: string;
  caption?: string; // the text and the files that the post already has
  saved?: UploadItem[];
  button: string;
  isSending: boolean; // also after a success, until the next page opens
  error: ReactNode; // why the last try failed
  onSend: (post: PostDraft) => void;
  children?: ReactNode; // for example, "Cancel"
};

export function PostForm({ title, caption = '', saved = [], button, isSending, error, onSend, children }: PostFormProps) {
  const { t } = useTranslation('post');
  const id = useId();
  const [text, setText] = useState(caption);
  const list = usePostFiles(saved);

  const { files } = list;
  const mediaIds = files.flatMap((file) => (file.state === 'ready' && file.media ? [file.media.id] : []));
  const isReady = files.length > 0 && files.length <= MAX_FILES && mediaIds.length === files.length;
  const length = countLetters(text);
  const isTooLong = length > MAX_CAPTION;

  return (
    // fieldset: while the post is on its way, nothing inside can be pressed or changed
    <fieldset disabled={isSending} className="min-w-0 overflow-hidden rounded-xl border border-border">
      <h1 className="border-b border-border py-3 text-center font-semibold">{title}</h1>
      <FileList list={list} />
      <div className="flex flex-col gap-3 border-t border-border p-4">
        <label htmlFor={id} className="text-xs font-semibold text-muted">{t('form.caption')}</label>
        <textarea id={id} rows={5} value={text} onChange={(event) => setText(event.target.value)}
          aria-invalid={isTooLong} aria-describedby={`${id}-counter`}
          className="w-full rounded-lg border border-border bg-surface px-3 py-2.5 text-base disabled:text-muted" />
        <p id={`${id}-counter`} className={`text-right text-xs ${isTooLong ? 'font-bold' : 'text-muted'}`}>
          {t('form.counter', { number: length, max: MAX_CAPTION })}
        </p>
        {isTooLong && <Problem>{t('form.tooLong')}</Problem>}
        {error && !isSending && <Problem>{error}</Problem>}
        <button type="button" disabled={isSending || !isReady || isTooLong} onClick={() => onSend({ caption: text, mediaIds })} className={mainButton}>
          {button}
        </button>
        {children}
      </div>
    </fieldset>
  );
}

/** Counts as the server does: a new line is one letter, spaces around the text do not count. */
function countLetters(text: string): number {
  return text.replaceAll('\r\n', '\n').trim().length;
}

function Problem({ children }: { children: ReactNode }) {
  return (
    <div role="alert" className="flex items-center gap-2 text-sm">
      <CircleAlert aria-hidden className="size-5 shrink-0" />
      <div>{children}</div>
    </div>
  );
}
