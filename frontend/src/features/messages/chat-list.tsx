// The list of conversations: the usual ones or the requests.
import { ArrowLeft, BellOff, CircleAlert, LoaderCircle, SquarePen } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Avatar } from '../../shared/ui/avatar';
import { quietButton } from '../../shared/ui/button-style';
import { chatPath, useConversations, useMessageCounts, withoutRepeats, type Box, type Conversation } from './api';
import { GroupAvatar } from './group-avatar';
import { NewChat } from './new-chat';
import { shortTime } from './time';
import { useSnippet } from './use-snippet';

export function ChatList({ box, openId }: { box: Box; openId?: string }) {
  const { t } = useTranslation(['messages', 'shell']);
  const [isChoosing, setIsChoosing] = useState(false);
  const { requests } = useMessageCounts();
  const back = t('back');
  return (
    <>
      <header className="flex items-center gap-3 pb-3 md:p-5 md:pb-3">
        {box === 'requests' && (
          <Link href="/messages" aria-label={back} title={back} className="rounded-full p-1.5 hover:bg-surface">
            <ArrowLeft aria-hidden className="size-6" />
          </Link>
        )}
        <h1 className="mr-auto truncate text-xl font-bold">{box === 'main' ? t('shell:menu.messages') : t('requests')}</h1>
        {box === 'main' && (
          <>
            <Link href="/messages/requests" className={`text-sm font-semibold hover:opacity-70 ${requests > 0 ? 'text-accent' : 'text-muted'}`}>
              {requests > 0 ? t('requestsNumber', { number: requests }) : t('requests')}
            </Link>
            <button type="button" aria-label={t('new')} title={t('new')} onClick={() => setIsChoosing(true)} className="cursor-pointer rounded-full p-1.5 hover:bg-surface">
              <SquarePen aria-hidden className="size-6" />
            </button>
          </>
        )}
      </header>
      {box === 'requests' && <p className="pb-3 text-xs text-muted md:px-5">{t('requestsHint')}</p>}
      <div className="min-h-0 flex-1 overflow-y-auto [scrollbar-width:thin] md:px-2"><Rows box={box} openId={openId} /></div>
      {isChoosing && <NewChat onClose={() => setIsChoosing(false)} />}
    </>
  );
}

function Rows({ box, openId }: { box: Box; openId?: string }) {
  const { t } = useTranslation('messages');
  const { data, isFetching, isFetchNextPageError, hasNextPage, fetchNextPage, refetch } = useConversations(box);
  const rows = withoutRepeats(data?.pages.flatMap((part) => part.items) ?? []);

  if (!data && isFetching) {
    return (
      <p role="status" className="flex items-center justify-center gap-3 py-10 text-sm text-muted">
        <LoaderCircle aria-hidden className="size-5 animate-spin" />
        {t('loadingList')}
      </p>
    );
  }
  if (!data) {
    return (
      <div role="alert" className="flex flex-col items-center gap-3 py-10 text-sm text-muted">
        <CircleAlert aria-hidden className="size-6" />
        {t('listFailed')}
        <button type="button" className={quietButton} onClick={() => void refetch()}>{t('retry')}</button>
      </div>
    );
  }
  if (rows.length === 0) return <p className="py-10 text-center text-sm text-muted">{t(box === 'main' ? 'empty' : 'noRequests')}</p>;
  return (
    <>
      <ul>{rows.map((row) => <Row key={row.id} conversation={row} isOpen={row.id === openId} />)}</ul>
      {isFetchNextPageError && <p role="alert" className="pt-3 text-center text-sm text-muted">{t('listFailed')}</p>}
      {hasNextPage && (
        <button type="button" disabled={isFetching} onClick={() => void fetchNextPage()} className={`my-3 w-full ${quietButton}`}>{t('more')}</button>
      )}
    </>
  );
}

function Row({ conversation, isOpen }: { conversation: Conversation; isOpen: boolean }) {
  const { t } = useTranslation('messages');
  const snippet = useSnippet();
  const { id, person, group, last, isMuted } = conversation;
  const isUnread = conversation.isUnread && !isMuted; // a muted chat does not call me
  return (
    <li>
      <Link href={chatPath(id)} aria-current={isOpen ? 'page' : undefined}
        className={`flex items-center gap-3 rounded-lg px-2 py-2 hover:bg-surface md:px-3 ${isOpen ? 'bg-surface' : ''}`}>
        {group ? <GroupAvatar url={group.photoUrl} className="size-14" /> : <Avatar url={person?.avatarUrl} className="size-14" />}
        <span className={`min-w-0 flex-1 text-sm ${isUnread ? 'font-bold' : ''}`}>
          <span className="block truncate">{group?.name ?? person?.fullName ?? t('deletedUser')}</span>
          {last && (
            <span className={`flex gap-1 text-xs ${isUnread ? '' : 'text-muted'}`}>
              <span className="truncate">{snippet(last, Boolean(group))}</span>
              <time dateTime={last.createdAt} className="shrink-0 font-normal text-muted">· {shortTime(last.createdAt)}</time>
            </span>
          )}
        </span>
        {isMuted && <span className="shrink-0 text-muted"><BellOff aria-hidden className="size-4" /><span className="sr-only">{t('chatMenu.muted')}</span></span>}
        {isUnread && <span className="size-2 shrink-0 rounded-full bg-accent"><span className="sr-only">{t('unread')}</span></span>}
      </Link>
    </li>
  );
}
