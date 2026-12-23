import { useTranslation } from 'react-i18next';

export function HomePage() {
  const { t } = useTranslation('shell');
  return <p className="py-16 text-center text-muted">{t('home.empty')}</p>;
}
