'use client';

// A new post. Features 004 (files) and 005 (posts) will make it work.
import { Images } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { mainButton } from '../../shared/ui/button-style';
import { EmptyState } from '../../shared/ui/empty-state';

export function CreatePage() {
  const { t } = useTranslation('pages');
  return (
    <div className="overflow-hidden rounded-xl border border-border">
      <h1 className="border-b border-border py-3 text-center font-semibold">{t('create.title')}</h1>
      <div className="flex min-h-[55dvh] items-center justify-center px-4">
        <EmptyState icon={Images} heading="h2" title={t('create.place')}>
          <button type="button" disabled className={mainButton}>{t('create.choose')}</button>
        </EmptyState>
      </div>
    </div>
  );
}
