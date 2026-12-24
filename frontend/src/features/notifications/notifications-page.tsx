// Feature 016 will show the list here.
import { Heart } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { EmptyState } from '../../shared/ui/empty-state';

export function NotificationsPage() {
  const { t } = useTranslation(['pages', 'shell']);
  return (
    <>
      <h1 className="text-2xl font-bold">{t('shell:menu.notifications')}</h1>
      <EmptyState icon={Heart} heading="h2" title={t('notifications.empty')} />
    </>
  );
}
