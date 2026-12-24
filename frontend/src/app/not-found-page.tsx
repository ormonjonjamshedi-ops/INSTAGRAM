import { Unlink } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { EmptyState } from '../shared/ui/empty-state';

export function NotFoundPage() {
  const { t } = useTranslation('shell');
  return (
    <EmptyState icon={Unlink} title={t('unavailable.title')}>
      <Link to="/" className="rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-on-accent transition-opacity hover:opacity-85">
        {t('unavailable.goHome')}
      </Link>
    </EmptyState>
  );
}
