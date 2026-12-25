'use client';

// What happened: likes, comments, replies, new followers.
// The follow requests are a line on top, with their number.
import { ChevronRight, Heart, LoaderCircle } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import Link from 'next/link';
import { quietButton } from '../../shared/ui/button-style';
import { EmptyState } from '../../shared/ui/empty-state';
import { RequestsIcon } from '../../shared/ui/icons';
import { useRequestCount } from '../follow/api';
import { groupOf, groups, useNotifications } from './api';
import { NotificationItem } from './notification-item';

export function NotificationsPage() {
  const { t } = useTranslation(['pages', 'shell', 'follow']);
  const count = useRequestCount();
  return (
    <>
      <h1 className="mb-4 text-2xl font-bold">{t('shell:menu.notifications')}</h1>
      <Link href="/notifications/requests" className="flex items-center gap-4 rounded-lg p-3 hover:bg-surface">
        <span className="rounded-full border border-border p-2.5">
          <RequestsIcon className="size-6" />
        </span>
        <span className="min-w-0 flex-1">
          <b className="block font-semibold">{t('shell:menu.requests')}</b>
          <span className="text-sm text-muted">{count > 0 ? t('follow:waiting', { number: count }) : t('requests.empty')}</span>
        </span>
        <ChevronRight aria-hidden className="size-5 text-muted" />
      </Link>
      <NotificationList />
    </>
  );
}

function NotificationList() {
  const { t } = useTranslation(['notifications', 'pages']);
  const { items, isNew, query } = useNotifications();
  const { error, isFetching, hasNextPage, isFetchingNextPage, fetchNextPage, refetch } = query;

  if (!items && error && !isFetching) {
    return (
      <div role="alert" className="flex flex-col items-center gap-3 py-20 text-muted">
        {t('failed')}
        <button type="button" className={quietButton} onClick={() => void refetch()}>{t('retry')}</button>
      </div>
    );
  }
  if (!items) {
    return (
      <p role="status" className="flex items-center justify-center gap-3 py-20 text-muted">
        <LoaderCircle aria-hidden className="size-5 animate-spin" />
        {t('loading')}
      </p>
    );
  }
  if (items.length === 0) return <EmptyState icon={Heart} heading="h2" title={t('pages:notifications.empty')} />;

  return (
    <>
      {groups.map((group) => {
        const own = items.filter((item) => groupOf(item.createdAt) === group);
        return own.length > 0 && (
          <section key={group} aria-labelledby={`group-${group}`}>
            <h2 id={`group-${group}`} className="mt-4 mb-2 px-3 font-semibold">{t(`groups.${group}`)}</h2>
            <ul className="flex flex-col gap-1">
              {own.map((item) => <li key={item.key}><NotificationItem item={item} isNew={isNew(item)} /></li>)}
            </ul>
          </section>
        );
      })}
      {error && !isFetching && <p role="alert" className="pt-3 text-center text-sm text-muted">{t('failed')}</p>}
      {hasNextPage && (
        <button type="button" disabled={isFetchingNextPage} onClick={() => void fetchNextPage()} className={`my-3 w-full ${quietButton}`}>
          {t('more')}
        </button>
      )}
    </>
  );
}
