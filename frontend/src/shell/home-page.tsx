'use client';

// The first page: stories on top, posts under them. Both are empty until their features are ready.
import { Camera, Plus } from 'lucide-react';
import { useMe } from '../features/auth/use-me';
import { Avatar } from '../shared/ui/avatar';
import { useTranslation } from 'react-i18next';
import { EmptyState } from '../shared/ui/empty-state';

export function HomePage() {
  const { t } = useTranslation(['shell', 'pages']);
  const me = useMe();
  return (
    <>
      <div className="pb-4">
        {/* Feature 012 (stories) makes this button work. */}
        <button type="button" disabled className="flex w-22 flex-col items-center gap-1.5 text-xs text-muted">
          <span className="relative rounded-full border-2 border-border p-1">
            <Avatar url={me?.avatarUrl} className="size-18" />
            <Plus aria-hidden strokeWidth={3} className="absolute right-0 bottom-0 size-6 rounded-full border-2 border-bg bg-accent p-0.5 text-on-accent" />
          </span>
          {t('pages:home.story')}
        </button>
      </div>
      <EmptyState icon={Camera} title={t('home.empty')} />
    </>
  );
}
