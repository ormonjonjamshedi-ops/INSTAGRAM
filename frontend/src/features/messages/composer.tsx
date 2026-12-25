// The place for a new message: a text, photos and videos, or a voice. Enter sends, Shift+Enter makes a new line.
import { Image, Mic } from 'lucide-react';
import { useState, type KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useUploadList, type UploadItem } from '../media/use-upload-list';
import { countLetters } from '../post/count-letters';
import { FileInput } from '../post/file-list';
import type { Content } from './api';
import { AttachedFiles } from './attached-files';
import { useOutbox } from './outbox';
import { useRecorder } from './use-recorder';
import { VoiceRecorder } from './voice-recorder';

const MAX_TEXT = 1000;
const SHOW_COUNTER_FROM = 900;

const textContent = (text: string): Content => ({ kind: 'TEXT', text, file: null, post: null, story: null });
const fileContent = ({ kind, media }: UploadItem): Content => ({
  // We know the real size only after the server has shown the message.
  kind: 'FILE', text: null, post: null, story: null, file: { ...media!, kind: kind === 'photo' ? 'IMAGE' : 'VIDEO', width: 0, height: 0, durationSec: null },
});

type ComposerProps = { conversationId: string; onSend: () => void };

export function Composer({ conversationId, onSend }: ComposerProps) {
  const { t } = useTranslation('messages');
  const [text, setText] = useState('');
  const outbox = useOutbox(conversationId);
  const files = useUploadList();
  const recorder = useRecorder();

  const length = countLetters(text);
  const isReady = files.items.every((item) => item.state === 'ready');
  const hasSomething = length > 0 || files.items.length > 0;
  const canSend = hasSomething && isReady && length <= MAX_TEXT;

  function send(content: Content) {
    outbox.send(content);
    onSend();
  }

  /** Every file is its own message, the text goes after them. */
  function sendAll() {
    if (!canSend) return;
    for (const item of files.items) {
      send(fileContent(item));
      files.remove(item.key);
    }
    if (length > 0) send(textContent(text.trim()));
    setText('');
    files.add([]); // forgets the errors of the old files
  }

  function onKey(event: KeyboardEvent) {
    // isComposing: the person is still choosing a letter, for example in Japanese.
    if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return;
    event.preventDefault();
    sendAll();
  }

  if (recorder.state.step !== 'idle') {
    return (
      <div className="pt-2 md:p-4">
        <VoiceRecorder recorder={recorder} onReady={(content) => {
          send(content);
          recorder.cancel(); // it is in the list of messages now
        }} />
      </div>
    );
  }
  return (
    <div className="pt-2 md:p-4">
      <AttachedFiles list={files} />
      {recorder.state.error && <p role="alert" className="pb-2 pl-4 text-xs">{t(`record.${recorder.state.error}`)}</p>}
      <div className="flex items-end gap-2 rounded-3xl border border-border px-3 py-2 has-[textarea:focus-visible]:border-accent">
        <label title={t('attach')} className="cursor-pointer rounded-full p-1.5 hover:bg-surface has-focus-visible:outline-2">
          <Image aria-hidden className="size-5" />
          <span className="sr-only">{t('attach')}</span>
          <FileInput onChoose={files.add} />
        </label>
        <textarea rows={1} value={text} onChange={(event) => setText(event.target.value)} onKeyDown={onKey}
          aria-label={t('field')} placeholder={t('field')} aria-invalid={length > MAX_TEXT}
          className="field-sizing-content max-h-32 min-w-0 flex-1 resize-none bg-bg py-1 text-base outline-none! placeholder:text-muted" />
        {hasSomething ? (
          <button type="button" disabled={!canSend} onClick={sendAll}
            className="cursor-pointer py-1.5 text-sm font-semibold text-accent hover:opacity-70 disabled:cursor-not-allowed disabled:text-muted">
            {t('send')}
          </button>
        ) : (
          <button type="button" aria-label={t('record.start')} title={t('record.start')} onClick={recorder.start} className="cursor-pointer rounded-full p-1.5 hover:bg-surface">
            <Mic aria-hidden className="size-5" />
          </button>
        )}
      </div>
      {length >= SHOW_COUNTER_FROM && (
        <p role={length > MAX_TEXT ? 'alert' : undefined} className={`pt-1 pl-4 text-xs ${length > MAX_TEXT ? 'font-bold' : 'text-muted'}`}>
          {t(length > MAX_TEXT ? 'tooLong' : 'counter', { number: length, max: MAX_TEXT })}
        </p>
      )}
    </div>
  );
}
