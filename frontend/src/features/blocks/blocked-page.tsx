'use client';

// /settings/blocked: the people I have blocked. Only I see this list.
import { Ban } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { EmptyState } from '../../shared/ui/empty-state';
import { PeopleList } from '../follow/people-list';
import { useBlocked } from './api';
import { UnblockButton } from './unblock-button';

export function BlockedPage() {
  const { t } = useTranslation('moderation');
  const list = useBlocked();
  return (
    <section className="mx-auto max-w-[470px]">
      <h1 className="mb-4 text-2xl font-bold">{t('block.list')}</h1>
      <PeopleList list={list} empty={<EmptyState icon={Ban} heading="h2" title={t('block.empty')} />}
        action={(person) => <UnblockButton person={person} />} />
    </section>
  );
}
