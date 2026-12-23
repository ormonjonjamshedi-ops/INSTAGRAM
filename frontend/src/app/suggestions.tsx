import { useTranslation } from 'react-i18next';

/** Feature 006 puts the list of people here. Hidden below 1280 px (AC34). */
export function Suggestions() {
  const { t } = useTranslation('shell');
  return (
    <aside className="hidden w-80 shrink-0 p-6 xl:block">
      <h2 className="mb-3 font-semibold text-muted">{t('suggestions.title')}</h2>
      <p>{t('suggestions.empty')}</p>
    </aside>
  );
}
