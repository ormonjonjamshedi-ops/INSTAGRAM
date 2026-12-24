'use client';

// Chats: the list on the left, the open chat on the right. A phone shows only the list.
// Feature 013 will make it work.
import { useTranslation } from 'react-i18next';
import { mainButton } from '../../shared/ui/button-style';
import { EmptyState } from '../../shared/ui/empty-state';
import { MessagesIcon } from '../../shared/ui/icons';

export function MessagesPage() {
  const { t } = useTranslation(['pages', 'shell']);
  return (
    <div className="flex min-h-[70dvh] md:rounded-lg md:border md:border-border">
      <section aria-label={t('messages.list')} className="w-full md:w-56 md:shrink-0 md:border-r md:border-border md:p-4">
        <h1 className="mb-5 text-2xl font-bold">{t('shell:menu.messages')}</h1>
        <p className="text-sm text-muted">{t('messages.empty')}</p>
      </section>

      <section aria-label={t('messages.chat')} className="hidden flex-1 items-center justify-center px-4 md:flex">
        <EmptyState icon={MessagesIcon} heading="h2" title={t('messages.yours')}>
          <button type="button" disabled className={mainButton}>{t('messages.write')}</button>
        </EmptyState>
      </section>
    </div>
  );
}
