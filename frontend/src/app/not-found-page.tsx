import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

export function NotFoundPage() {
  const { t } = useTranslation('shell');
  return (
    <div className="py-16 text-center">
      <h1 className="mb-4 text-xl font-semibold">{t('unavailable.title')}</h1>
      <Link to="/" className="text-accent">
        {t('unavailable.goHome')}
      </Link>
    </div>
  );
}
