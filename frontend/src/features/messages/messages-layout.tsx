'use client';

// All pages of messages: the list on the left, the open chat on the right.
// A phone shows only one of them.
import { useParams, usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useConversation } from './api';
import { ChatList } from './chat-list';

export function MessagesLayout({ children }: { children: ReactNode }) {
  const { t } = useTranslation('messages');
  const { id } = useParams<{ id?: string }>();
  const isRequestsPage = usePathname() === '/messages/requests';
  return (
    <div className="flex h-[calc(100dvh-9.25rem)] min-h-96 overflow-hidden md:h-[calc(100dvh-4rem)] md:rounded-lg md:border md:border-border">
      <section aria-label={t('list')} className={`${id ? 'hidden md:flex' : 'flex'} w-full min-w-0 flex-col md:w-80 md:shrink-0 md:border-r md:border-border`}>
        {id ? <ListOfOpenChat id={id} /> : <ChatList box={isRequestsPage ? 'requests' : 'main'} />}
      </section>
      <section aria-label={t('chat')} className={`${id ? 'flex' : 'hidden md:flex'} min-w-0 flex-1 flex-col`}>{children}</section>
    </div>
  );
}

/** While a request is open, the list on the left shows the requests. */
function ListOfOpenChat({ id }: { id: string }) {
  const { data } = useConversation(id);
  return <ChatList box={data?.isRequest ? 'requests' : 'main'} openId={id} />;
}
