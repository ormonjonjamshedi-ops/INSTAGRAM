// Feature 006 will show the list here.
import { UserPlus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { EmptyState } from '../../shared/ui/empty-state';

export function RequestsPage() {
  const { t } = useTranslation(['pages', 'shell']);
  return (
    <>
      <h1 className="text-2xl font-bold">{t('shell:menu.requests')}</h1>
      <EmptyState icon={UserPlus} heading="h2" title={t('requests.empty')} />
    </>
  );
}
