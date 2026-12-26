// The place for a new message: a text, photos and videos, or a voice. Enter sends, Shift+Enter makes a new line.
// Chosen files stand above the field and have their own "send".
import { Image, Mic } from 'lucide-react';
import { useState, type KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { countLetters } from '../post/count-letters';
import { FileInput, Problems } from '../post/file-list';
import type { Content } from './api';
import { ChosenFiles } from './chosen-files';
import { useOutbox } from './outbox';
import { useTellTyping } from './typing';
import type { FileSending } from './use-file-sending';
import { useRecorder } from './use-recorder';
import { VoiceRecorder } from './voice-recorder';

const MAX_TEXT = 1000;
const SHOW_COUNTER_FROM = 900;

const textContent = (text: string): Content => ({ kind: 'TEXT', text, file: null, post: null, story: null });

type ComposerProps = { conversationId: string; files: FileSending; onSend: () => void };

export function Composer({ conversationId, files, onSend }: ComposerProps) {
  const { t } = useTranslation('messages');
  const [text, setText] = useState('');
  const outbox = useOutbox(conversationId);
  const recorder = useRecorder();
  const tellTyping = useTellTyping(conversationId);

  const length = countLetters(text);
  const canSend = length > 0 && length <= MAX_TEXT;

  function send(content: Content) {
    outbox.send(content);
    onSend();
  }

  function sendText() {
    if (!canSend) return;
    send(textContent(text.trim()));
    setText('');
    files.add([]); // forgets the errors of the old files
  }

  function onKey(event: KeyboardEvent) {
    // isComposing: the person is still choosing a letter, for example in Japanese.
    if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return;
    event.preventDefault();
    sendText();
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
      <Problems files={[]} refused={files.refused} isTooMany={false} />
      {files.chosen.length > 0 && <ChosenFiles files={files} onSend={onSend} />}
      {recorder.state.error && <p role="alert" className="pb-2 pl-4 text-xs">{t(`record.${recorder.state.error}`)}</p>}
      <div className="flex items-end gap-2 rounded-3xl border border-border px-3 py-2 has-[textarea:focus-visible]:border-accent">
        <label title={t('attach')} className="cursor-pointer rounded-full p-1.5 hover:bg-surface has-focus-visible:outline-2">
          <Image aria-hidden className="size-5" />
          <span className="sr-only">{t('attach')}</span>
          <FileInput onChoose={files.add} />
        </label>
        <textarea rows={1} value={text} onChange={(event) => {
            setText(event.target.value);
            tellTyping(event.target.value);
          }} onKeyDown={onKey}
          aria-label={t('field')} placeholder={t('field')} aria-invalid={length > MAX_TEXT}
          className="field-sizing-content max-h-32 min-w-0 flex-1 resize-none bg-bg py-1 text-base outline-none! placeholder:text-muted" />
        {length > 0 ? (
          <button type="button" disabled={!canSend} onClick={sendText}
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
