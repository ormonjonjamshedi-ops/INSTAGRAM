// Замок: аккаунт закрыт, а я не подписан.
import { Lock } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { EmptyState } from '../../shared/ui/empty-state';

export function PrivateAccount() {
  const { t } = useTranslation('follow');
  return (
    <EmptyState icon={Lock} heading="h2" title={t('private.title')}>
      <p className="text-sm text-muted">{t('private.text')}</p>
    </EmptyState>
  );
}
