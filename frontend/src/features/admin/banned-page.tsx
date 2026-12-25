'use client';

// /admin/banned: the banned people, and the way back for them. Only for the admin.
import { ArrowLeft, UserX } from 'lucide-react';
import Link from 'next/link';
import { useTranslation } from 'react-i18next';
import { quietButton } from '../../shared/ui/button-style';
import { EmptyState } from '../../shared/ui/empty-state';
import { NotFoundPage } from '../../shell/not-found-page';
import { useMe } from '../auth/use-me';
import type { Card } from '../follow/api';
import { PeopleList } from '../follow/people-list';
import { useBanned, useUnban } from './api';

export function BannedPage() {
  const me = useMe();
  if (!me) return null;
  return me.isAdmin ? <Banned /> : <NotFoundPage />;
}

function Banned() {
  const { t } = useTranslation('moderation');
  return (
    <section className="mx-auto max-w-[470px]">
      <div className="mb-4 flex items-center gap-3">
        <Link href="/admin/reports" aria-label={t('admin.reports')} title={t('admin.reports')} className="rounded-full p-1.5 hover:bg-surface">
          <ArrowLeft aria-hidden className="size-6" />
        </Link>
        <h1 className="text-2xl font-bold">{t('admin.banned')}</h1>
      </div>
      <PeopleList list={useBanned()} empty={<EmptyState icon={UserX} heading="h2" title={t('admin.empty.banned')} />}
        action={(person) => <UnbanButton person={person} />} />
    </section>
  );
}

function UnbanButton({ person }: { person: Card }) {
  const { t } = useTranslation('moderation');
  const { mutate, isPending, isError } = useUnban(person.id);
  return (
    <div className="shrink-0">
      <button type="button" disabled={isPending} aria-label={`${t('admin.unban')}: ${person.username}`} onClick={() => mutate()} className={quietButton}>
        {t('admin.unban')}
      </button>
      {isError && <p role="alert" className="mt-1 text-xs text-muted">{t('failed')}</p>}
    </div>
  );
}
