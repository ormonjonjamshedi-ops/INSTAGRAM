'use client';

// Search of people. Feature 014 will make it work.
import { Search } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { EmptyState } from '../../shared/ui/empty-state';

export function SearchPage() {
  const { t } = useTranslation(['pages', 'shell']);
  const name = t('shell:menu.search');
  return (
    <>
      <h1 className="mb-5 text-2xl font-bold">{name}</h1>
      <input type="search" disabled aria-label={name} placeholder={name}
        className="w-full rounded-lg bg-surface px-4 py-2.5 placeholder:text-muted disabled:cursor-not-allowed" />
      <EmptyState icon={Search} heading="h2" title={t('search.empty')} />
    </>
  );
}
