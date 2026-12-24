// The right column. Feature 006 will show people here. Screens under 1280 px hide it.
import { useTranslation } from 'react-i18next';

export function Suggestions() {
  const { t } = useTranslation('shell');
  return (
    <aside className="hidden w-80 shrink-0 pt-4 text-sm xl:block">
      <h2 className="mb-4 font-semibold text-muted">{t('suggestions.title')}</h2>
      <p>{t('suggestions.empty')}</p>
    </aside>
  );
}
