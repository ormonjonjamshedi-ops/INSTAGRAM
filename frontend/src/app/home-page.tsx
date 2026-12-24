import { Camera } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { EmptyState } from '../shared/ui/empty-state';

export function HomePage() {
  const { t } = useTranslation('shell');
  return <EmptyState icon={Camera} title={t('home.empty')} />;
}
