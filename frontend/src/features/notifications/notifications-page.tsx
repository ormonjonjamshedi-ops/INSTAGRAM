'use client';

// What happened: likes, comments, new followers. Feature 016 will show the list.
// The follow requests are a line on top, with their number.
import { ChevronRight, Heart } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import Link from 'next/link';
import { EmptyState } from '../../shared/ui/empty-state';
import { RequestsIcon } from '../../shared/ui/icons';
import { useRequestCount } from '../follow/api';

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
      <EmptyState icon={Heart} heading="h2" title={t('notifications.empty')} />
    </>
  );
}
