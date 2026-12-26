// A text under the story of another person: it goes to our conversation with the author, together with the story (R-055).
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRef, useState, type FormEvent, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { openConversation, refreshConversation } from '../messages/api';
import { reasonOf, sendMessage } from '../messages/outbox';

const MAX_TEXT = 1000;

type StoryReplyProps = {
  field: RefObject<HTMLInputElement | null>;
  authorId: string;
  storyId: string;
  onWriting: (isWriting: boolean) => void; // the story waits while I write
};

export function StoryReply({ field, authorId, storyId, onWriting }: StoryReplyProps) {
  const { t } = useTranslation(['stories', 'messages']);
  const client = useQueryClient();
  const [text, setText] = useState('');
  const messageId = useRef(crypto.randomUUID()); // the second try has the same id, so the message is written once
  const { mutate, isPending, isSuccess, error, reset } = useMutation({
    mutationFn: async (typed: string) => {
      const conversation = await openConversation(authorId);
      await sendMessage(conversation.id, messageId.current, { storyId, text: typed });
      return conversation.id;
    },
    onSuccess: (conversationId) => {
      messageId.current = crypto.randomUUID();
      setText('');
      field.current?.blur();
      onWriting(false);
      refreshConversation(client, conversationId);
    },
  });

  function change(typed: string) {
    setText(typed);
    if (isSuccess || error) {
      messageId.current = crypto.randomUUID(); // another text is another message
      reset();
    }
  }

  function send(event: FormEvent) {
    event.preventDefault();
    if (text.trim() && !isPending) mutate(text.trim());
  }

  return (
    <form onSubmit={send} className="min-w-0 flex-1">
      <div className="flex items-center gap-2 rounded-full border border-border px-4 focus-within:border-accent">
        <input ref={field} value={text} onChange={(event) => change(event.target.value)} maxLength={MAX_TEXT} readOnly={isPending}
          onFocus={() => onWriting(true)} onBlur={() => onWriting(text.trim() !== '')}
          autoComplete="off" enterKeyHint="send" aria-label={t('reply.field')} placeholder={t('reply.field')}
          className="min-w-0 flex-1 bg-bg py-2.5 text-base outline-none! placeholder:text-muted" />
        {text.trim() && (
          <button disabled={isPending} className="cursor-pointer text-sm font-semibold text-accent hover:opacity-70 disabled:cursor-not-allowed disabled:text-muted">
            {t(isPending ? 'messages:sending' : 'messages:send')}
          </button>
        )}
      </div>
      {isSuccess && <p role="status" className="pt-1 pl-4 text-xs text-muted">{t('reply.sent')}</p>}
      {error && <p role="alert" className="pt-1 pl-4 text-xs">{t(`messages:failed.${reasonOf(error) ?? 'failed'}`)}</p>}
    </form>
  );
}
