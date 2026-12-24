'use client';

// Short videos in a tall frame (9:16). Feature 015 will play them here.
import { useTranslation } from 'react-i18next';
import { EmptyState } from '../../shared/ui/empty-state';
import { ReelsIcon } from '../../shared/ui/icons';

export function ReelsPage() {
  const { t } = useTranslation('pages');
  return (
    <div className="mx-auto flex aspect-[9/16] max-h-[calc(100dvh-8rem)] max-w-full items-center justify-center rounded-lg border border-border bg-surface">
      <EmptyState icon={ReelsIcon} title={t('reels.empty')} />
    </div>
  );
}
