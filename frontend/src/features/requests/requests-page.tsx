'use client';

// People who want to follow me. It opens from the notifications. Feature 006 will show the list here.
import { ArrowLeft, UserPlus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import Link from 'next/link';
import { EmptyState } from '../../shared/ui/empty-state';

export function RequestsPage() {
  const { t } = useTranslation(['pages', 'shell']);
  const back = t('shell:menu.notifications');
  return (
    <>
      <div className="flex items-center gap-3">
        <Link href="/notifications" aria-label={back} title={back} className="rounded-full p-1.5 hover:bg-surface">
          <ArrowLeft aria-hidden className="size-6" />
        </Link>
        <h1 className="text-2xl font-bold">{t('shell:menu.requests')}</h1>
      </div>
      <EmptyState icon={UserPlus} heading="h2" title={t('requests.empty')} />
    </>
  );
}
