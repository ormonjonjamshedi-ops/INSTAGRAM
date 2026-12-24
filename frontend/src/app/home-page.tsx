// The first page: stories on top, posts under them. Both are empty until their features are ready.
import { Camera, Plus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { EmptyState } from '../shared/ui/empty-state';

export function HomePage() {
  const { t } = useTranslation(['shell', 'pages']);
  return (
    <>
      <div className="border-b border-border pb-4">
        {/* Feature 012 (stories) makes this button work. */}
        <button type="button" disabled className="flex w-20 flex-col items-center gap-1.5 text-xs text-muted">
          <span className="flex size-16 items-center justify-center rounded-full border border-border bg-surface">
            <Plus aria-hidden className="size-6" />
          </span>
          {t('pages:home.story')}
        </button>
      </div>
      <EmptyState icon={Camera} title={t('home.empty')} />
    </>
  );
}
