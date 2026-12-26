'use client';

// /messages/<id>: one conversation. The name on top, the messages in the middle, the field at the bottom.
import { ArrowLeft, CircleAlert, LoaderCircle } from 'lucide-react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Avatar } from '../../shared/ui/avatar';
import { mainButton, quietButton } from '../../shared/ui/button-style';
import { CallBar, CallButtons } from '../calls/call-center';
import { isStatus } from '../post/api';
import { profilePath } from '../profile/use-profile';
import { useAnswerChat, useConversation, type Conversation } from './api';
import { ChatMenu } from './chat-menu';
import { Composer } from './composer';
import { useFileSending, type FileSending } from './use-file-sending';
import { GroupAvatar } from './group-avatar';
import { GroupWindow } from './group-window';
import { MessageList } from './message-list';

export function ChatPage() {
  const { id } = useParams<{ id: string }>();
  return <Chat key={id} id={id} />; // key: another conversation starts with an empty field
}

function Chat({ id }: { id: string }) {
  const { t } = useTranslation('messages');
  const { data: conversation, error, isFetching, refetch } = useConversation(id);
  const files = useFileSending(id);
  const frame = useRef<HTMLDivElement>(null); // the box with the messages
  /** I have sent a message while reading the old ones: show the end of the chat. */
  function showEnd() {
    if (frame.current) frame.current.scrollTop = 0; // in a reversed list 0 is the bottom
  }

  if (isStatus(error, 404)) {
    return (
      <Middle>
        <p className="font-semibold">{t('notFound')}</p>
        <Link href="/messages" className={quietButton}>{t('back')}</Link>
      </Middle>
    );
  }
  if (!conversation && isFetching) {
    return (
      <Middle>
        <p role="status" className="flex items-center gap-3 text-sm text-muted">
          <LoaderCircle aria-hidden className="size-5 animate-spin" />
          {t('loadingChat')}
        </p>
      </Middle>
    );
  }
  if (!conversation) {
    return (
      <Middle>
        <div role="alert" className="flex flex-col items-center gap-3 text-sm text-muted">
          <CircleAlert aria-hidden className="size-6" />
          {t('chatFailed')}
          <button type="button" className={quietButton} onClick={() => void refetch()}>{t('retry')}</button>
        </div>
      </Middle>
    );
  }
  return (
    <>
      <Header conversation={conversation} />
      <CallBar conversationId={id} />
      <MessageList conversation={conversation} files={files} frame={frame} />
      {conversation.isRequest && <Answer conversation={conversation} />}
      <Bottom conversation={conversation} files={files} onSend={showEnd} />
    </>
  );
}

const Middle = ({ children }: { children: ReactNode }) => (
  <div className="m-auto flex flex-col items-center gap-4 p-4 text-center">{children}</div>
);

function Header({ conversation }: { conversation: Conversation }) {
  const { id, person, group, isRequest, canCall } = conversation;
  const { t } = useTranslation('messages');
  const [isOpen, setIsOpen] = useState(false); // the window of the group
  const back = t('back');
  const name = group ? (
    <>
      <GroupAvatar url={group.photoUrl} className="size-11" />
      <span className="min-w-0 text-sm">
        <b className="block truncate font-semibold">{group.name}</b>
        <span className="block truncate text-xs text-muted">{t('group.members', { number: group.memberCount })}</span>
      </span>
    </>
  ) : (
    <>
      <Avatar url={person?.avatarUrl} className="size-11" />
      <span className="min-w-0 text-sm">
        <b className="block truncate font-semibold">{person?.fullName ?? t('deletedUser')}</b>
        {person && <span className="block truncate text-xs text-muted">{person.username}</span>}
      </span>
    </>
  );
  return (
    <header className="flex items-center gap-3 border-b border-border pb-3 md:px-4 md:py-3">
      <Link href={isRequest ? '/messages/requests' : '/messages'} aria-label={back} title={back} className="rounded-full p-1.5 hover:bg-surface md:hidden">
        <ArrowLeft aria-hidden className="size-6" />
      </Link>
      {group && <button type="button" aria-haspopup="dialog" onClick={() => setIsOpen(true)} className="flex min-w-0 cursor-pointer items-center gap-3 text-left hover:opacity-70">{name}</button>}
      {isOpen && group && <GroupWindow id={id} group={group} onClose={() => setIsOpen(false)} />}
      {!group && (person
        ? <Link href={profilePath(person.username)} className="flex min-w-0 items-center gap-3 hover:opacity-70">{name}</Link>
        : <div className="flex min-w-0 items-center gap-3">{name}</div>)}
      <div className="ml-auto flex shrink-0 items-center gap-1">
        <CallButtons conversationId={id} canCall={canCall} />
        {!isRequest && <ChatMenu conversation={conversation} />}
      </div>
    </header>
  );
}

/** A request waits for my answer. Writing back accepts it too. */
function Answer({ conversation: { id, person } }: { conversation: Conversation }) {
  const { t } = useTranslation('messages');
  const router = useRouter();
  const { mutate, isPending, isError } = useAnswerChat(id, (answer) => {
    if (answer === 'decline') router.replace('/messages/requests');
  });
  return (
    <div className="border-t border-border px-4 py-3 text-center text-sm">
      <p className="mb-3">{t('requestQuestion', { name: person?.username ?? t('deletedUser') })}</p>
      <div className="flex justify-center gap-2">
        <button type="button" disabled={isPending} onClick={() => mutate('accept')} className={mainButton}>{t('accept')}</button>
        <button type="button" disabled={isPending} onClick={() => mutate('decline')} className={quietButton}>{t('decline')}</button>
      </div>
      {isError && <p role="alert" className="mt-3">{t('actionFailed')}</p>}
    </div>
  );
}

/** The field, or the reason why I cannot write now. */
function Bottom({ conversation: { id, person, writing }, files, onSend }: { conversation: Conversation; files: FileSending; onSend: () => void }) {
  const { t } = useTranslation('messages');
  if (writing === 'OPEN') return <Composer conversationId={id} files={files} onSend={onSend} />;
  return (
    <p className="border-t border-border px-4 py-4 text-center text-sm text-muted">
      {writing === 'WAIT' ? t('wait', { name: person?.username }) : t('gone')}
    </p>
  );
}
