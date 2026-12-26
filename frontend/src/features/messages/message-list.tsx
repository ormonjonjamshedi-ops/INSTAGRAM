// The messages of a chat: old ones on top, new ones at the bottom.
import { LoaderCircle } from 'lucide-react';
import { useEffect, useRef, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { quietButton } from '../../shared/ui/button-style';
import { useMessages, withoutRepeats, type Conversation, type Message } from './api';
import { EventLine } from './event-line';
import { MessageBubble } from './message-bubble';
import { useOutbox, type Outgoing } from './outbox';
import { OutgoingBubble } from './outgoing-bubble';
import { fullTime, isLongPause } from './time';
import { TypingLine } from './typing-line';
import { UploadingFile } from './uploading-file';
import type { FileSending } from './use-file-sending';
import { useReading } from './use-reading';

type MessageListProps = { conversation: Conversation; files: FileSending; frame: RefObject<HTMLDivElement | null> };

export function MessageList({ conversation, files, frame }: MessageListProps) {
  const { t } = useTranslation('messages');
  const { id, person, group, seenId } = conversation;
  const { data, isFetching, isFetchingNextPage, isFetchNextPageError, hasNextPage, fetchNextPage, refetch } = useMessages(id);
  const outbox = useOutbox(id);
  const messages = withoutRepeats(data?.pages.flatMap((part) => part.items) ?? []).toReversed(); // the server gives new ones first
  // arrived = the message is on the server already, only the answer was lost or is still on the way.
  const [arrived, outgoing] = [true, false].map((isHere) =>
    outbox.items.filter((item) => messages.some((message) => message.id === item.id) === isHere)) as [Outgoing[], Outgoing[]];
  useReading(conversation, messages);

  // Forget it here, or it would come back as a failed one after I delete the message.
  const { remove } = outbox;
  useEffect(() => arrived.forEach((item) => remove(item.id)));

  return (
    // flex-col-reverse: the browser keeps the bottom of the list in place, so new and old messages do not move the screen.
    <div ref={frame} className="flex min-h-0 flex-1 flex-col-reverse overflow-y-auto overscroll-contain py-4 pr-3 [scrollbar-width:thin] md:px-4">
      {/* shrink-0: without it the list is pressed into the frame and its top cannot be reached */}
      <div className="flex min-h-full shrink-0 flex-col justify-end">
        {/* Not while the list is being refreshed: the new messages would be lost */}
        {hasNextPage && !isFetching && !isFetchNextPageError && <TopLine onSeen={() => void fetchNextPage()} />}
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
        {data && messages.length + outgoing.length + files.leaving.length === 0 && <p className="m-auto text-sm text-muted">{t('noMessages')}</p>}
        <ol className="flex flex-col gap-1">
          {messages.map((message, i) => (
            <li key={message.id}>
              <TimeBefore message={message} before={messages[i - 1]} />
              {message.kind === 'EVENT' ? <EventLine message={message} /> : (
                <MessageBubble conversationId={id} isGroup={Boolean(group)} person={group ? message.sender ?? null : person} message={message}
                  canReact={(group || person !== null) && !conversation.isRequest}
                  hasName={Boolean(group) && !isSameSide(messages[i - 1], message)} isLastOfGroup={!isSameSide(message, messages[i + 1])} />
              )}
              {message.id === seenId && <p className="pt-1 pr-2 text-right text-xs text-muted">{t('seen')}</p>}
            </li>
          ))}
          {outgoing.map((item) => (
            <li key={item.id}><OutgoingBubble item={item} onRetry={() => outbox.retry(item)} onRemove={() => outbox.remove(item.id)} /></li>
          ))}
          {files.leaving.map((item) => <UploadingFile key={item.key} item={item} onCancel={() => files.take(item.key)} onRetry={() => files.retry(item.key)} />)}
        </ol>
        <TypingLine conversationId={id} isGroup={Boolean(group)} />
      </div>
    </div>
  );
}

/** Has the same person written both messages? A line about the group stands between two sides. */
const isSameSide = (one: Message | undefined, two: Message | undefined): boolean =>
  one !== undefined && two !== undefined && one.kind !== 'EVENT' && two.kind !== 'EVENT'
  && one.isMine === two.isMine && one.sender?.id === two.sender?.id;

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
