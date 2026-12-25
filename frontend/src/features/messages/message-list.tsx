// The messages of a chat: old ones on top, new ones at the bottom.
import { LoaderCircle } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { quietButton } from '../../shared/ui/button-style';
import { useMessages, withoutRepeats, type Conversation, type Message } from './api';
import { MessageBubble } from './message-bubble';
import { useOutbox } from './outbox';
import { OutgoingBubble } from './outgoing-bubble';
import { fullTime, isLongPause } from './time';
import { useReading } from './use-reading';

export function MessageList({ conversation }: { conversation: Conversation }) {
  const { t } = useTranslation('messages');
  const { id, person, seenId } = conversation;
  const { data, isFetching, isFetchingNextPage, isFetchNextPageError, hasNextPage, fetchNextPage, refetch } = useMessages(id);
  const outbox = useOutbox(id);
  const messages = withoutRepeats(data?.pages.flatMap((part) => part.items) ?? []).toReversed(); // the server gives new ones first
  // The message is on the server already, only its answer is still on the way.
  const outgoing = outbox.items.filter((item) => !messages.some((message) => message.id === item.id));
  useReading(conversation, messages);

  // I have sent a message while reading the old ones: show the end of the chat.
  const frame = useRef<HTMLDivElement>(null);
  const newest = (outgoing.at(-1) ?? messages.findLast((message) => message.isMine))?.id;
  useEffect(() => {
    if (newest) frame.current!.scrollTop = 0; // in a reversed list 0 is the bottom
  }, [newest]);

  return (
    // flex-col-reverse: the browser keeps the bottom of the list in place, so new and old messages do not move the screen.
    <div ref={frame} className="flex min-h-0 flex-1 flex-col-reverse overflow-y-auto overscroll-contain py-4 pr-3 [scrollbar-width:thin] md:px-4">
      {/* shrink-0: without it the list is pressed into the frame and its top cannot be reached */}
      <div className="flex min-h-full shrink-0 flex-col justify-end">
        {hasNextPage && !isFetchingNextPage && !isFetchNextPageError && <TopLine onSeen={() => void fetchNextPage()} />}
        {(isFetchingNextPage || (!data && isFetching)) && (
          <p role="status" className="flex items-center justify-center gap-3 py-4 text-sm text-muted">
            <LoaderCircle aria-hidden className="size-5 animate-spin" />
            {t('loadingChat')}
          </p>
        )}
        {!isFetching && (!data || isFetchNextPageError) && (
          <div role="alert" className="flex flex-col items-center gap-3 py-4 text-sm text-muted">
            {t('chatFailed')}
            <button type="button" className={quietButton} onClick={() => void (data ? fetchNextPage() : refetch())}>{t('retry')}</button>
          </div>
        )}
        {data && messages.length + outgoing.length === 0 && <p className="m-auto text-sm text-muted">{t('noMessages')}</p>}
        <ol className="flex flex-col gap-1">
          {messages.map((message, i) => (
            <li key={message.id}>
              <TimeBefore message={message} before={messages[i - 1]} />
              <MessageBubble conversationId={id} person={person} message={message} isLastOfGroup={messages[i + 1]?.isMine !== message.isMine} />
              {message.id === seenId && <p className="pt-1 pr-2 text-right text-xs text-muted">{t('seen')}</p>}
            </li>
          ))}
          {outgoing.map((item) => (
            <li key={item.id}><OutgoingBubble item={item} onRetry={() => outbox.retry(item)} onRemove={() => outbox.remove(item.id)} /></li>
          ))}
        </ol>
      </div>
    </div>
  );
}

/** After a long pause the time stands in the middle, like in other messengers. */
function TimeBefore({ message, before }: { message: Message; before?: Message }) {
  if (!isLongPause(before?.createdAt, message.createdAt)) return null;
  return <time dateTime={message.createdAt} className="block py-3 text-center text-xs text-muted">{fullTime(message.createdAt)}</time>;
}

/** An invisible line above the oldest message. When it comes near the screen, we ask for older messages. */
function TopLine({ onSeen }: { onSeen: () => void }) {
  const line = useRef<HTMLDivElement>(null);
  const seen = useRef(onSeen);
  useEffect(() => {
    seen.current = onSeen;
  });
  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting) seen.current();
    });
    observer.observe(line.current!);
    return () => observer.disconnect();
  }, []);
  return <div ref={line} className="h-px" />;
}
