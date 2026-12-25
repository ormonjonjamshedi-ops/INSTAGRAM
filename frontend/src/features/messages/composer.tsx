// The field for a new message. Enter sends, Shift+Enter makes a new line.
import { useState, type KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { countLetters } from '../post/count-letters';
import { useOutbox } from './outbox';

const MAX_TEXT = 1000;
const SHOW_COUNTER_FROM = 900;

export function Composer({ conversationId }: { conversationId: string }) {
  const { t } = useTranslation('messages');
  const [text, setText] = useState('');
  const { send } = useOutbox(conversationId);
  const length = countLetters(text);
  const canSend = length > 0 && length <= MAX_TEXT;

  function sendText() {
    if (!canSend) return;
    send({ text: text.trim() });
    setText('');
  }

  function onKey(event: KeyboardEvent) {
    // isComposing: the person is still choosing a letter, for example in Japanese.
    if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return;
    event.preventDefault();
    sendText();
  }

  return (
    <div className="pt-2 md:p-4">
      <div className="flex items-end gap-2 rounded-3xl border border-border px-4 py-2">
        <textarea rows={1} value={text} onChange={(event) => setText(event.target.value)} onKeyDown={onKey}
          aria-label={t('field')} placeholder={t('field')} aria-invalid={length > MAX_TEXT}
          className="field-sizing-content max-h-32 min-w-0 flex-1 resize-none bg-bg py-1 text-base outline-none placeholder:text-muted" />
        {length > 0 && (
          <button type="button" disabled={!canSend} onClick={sendText}
            className="cursor-pointer py-1.5 text-sm font-semibold text-accent hover:opacity-70 disabled:cursor-not-allowed disabled:text-muted">
            {t('send')}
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
