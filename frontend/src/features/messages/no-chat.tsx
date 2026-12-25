'use client';

// The right side when no chat is open.
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { mainButton } from '../../shared/ui/button-style';
import { EmptyState } from '../../shared/ui/empty-state';
import { MessagesIcon } from '../../shared/ui/icons';
import { NewChat } from './new-chat';

export function NoChat() {
  const { t } = useTranslation('messages');
  const [isChoosing, setIsChoosing] = useState(false);
  return (
    <div className="m-auto px-4">
      <EmptyState icon={MessagesIcon} heading="h2" title={t('yours')}>
        <button type="button" onClick={() => setIsChoosing(true)} className={mainButton}>{t('write')}</button>
      </EmptyState>
      {isChoosing && <NewChat onClose={() => setIsChoosing(false)} />}
    </div>
  );
}
