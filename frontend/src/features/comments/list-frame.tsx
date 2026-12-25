// The states of a list of comments or replies: loading, an error with "again", and the "more" button.
import { LoaderCircle } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { textButton } from '../../shared/ui/button-style';
import type { useCommentList } from './api';

type ListFrameProps = { list: ReturnType<typeof useCommentList>; children: ReactNode };

export function ListFrame({ list, children }: ListFrameProps) {
  const { t } = useTranslation('comments');
  const { data, isFetching, hasNextPage, isFetchingNextPage, isFetchNextPageError, fetchNextPage, refetch } = list;

  if (!data && isFetching) {
    return (
      <p role="status" className="flex items-center justify-center gap-2 py-6 text-xs text-muted">
        <LoaderCircle aria-hidden className="size-4 animate-spin" />
        {t('loading')}
      </p>
    );
  }
  if (!data) {
    return (
      <div role="alert" className="flex flex-col items-center gap-2 py-6 text-xs text-muted">
        {t('failed')}
        <button type="button" className={textButton} onClick={() => void refetch()}>{t('retry')}</button>
      </div>
    );
  }
  return (
    <>
      {children}
      {isFetchNextPageError && <p role="alert" className="pt-3 text-center text-xs text-muted">{t('failed')}</p>}
      {hasNextPage && (
        <button type="button" disabled={isFetchingNextPage} onClick={() => void fetchNextPage()} className={`mt-2 w-full py-2 ${textButton}`}>
          {t('more')}
        </button>
      )}
    </>
  );
}
