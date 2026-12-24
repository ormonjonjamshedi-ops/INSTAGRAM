// Waits for a post: loading, "not available", an error with "again", and then the page itself.
import type { UseQueryResult } from '@tanstack/react-query';
import { CircleAlert, LoaderCircle } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { mainButton } from '../../shared/ui/button-style';
import { EmptyState } from '../../shared/ui/empty-state';
import { NotFoundPage } from '../../shell/not-found-page';
import { isStatus, type PostView } from './api';

type WithPostProps = { query: UseQueryResult<PostView>; children: (post: PostView) => ReactNode };

export function WithPost({ query: { data: post, error, isFetching, refetch }, children }: WithPostProps) {
  const { t } = useTranslation('post');
  if (isStatus(error, 404)) return <NotFoundPage />; // hidden, deleted or never existed: the same page
  if (post) return children(post);
  if (isFetching) {
    return (
      <p role="status" className="flex items-center justify-center gap-3 py-20 text-muted">
        <LoaderCircle aria-hidden className="size-6 animate-spin" />
        {t('loading')}
      </p>
    );
  }
  return (
    <EmptyState icon={CircleAlert} title={t('failed')}>
      <button type="button" className={mainButton} onClick={() => void refetch()}>{t('retry')}</button>
    </EmptyState>
  );
}
