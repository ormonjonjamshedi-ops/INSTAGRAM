'use client';

// /reels: short videos over the whole screen, one after another. /reels/<id> begins with that reel.
import { CircleAlert, LoaderCircle } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { mainButton } from '../../shared/ui/button-style';
import { EmptyState } from '../../shared/ui/empty-state';
import { ReelsIcon } from '../../shared/ui/icons';
import { NotFoundPage } from '../../shell/not-found-page';
import { isStatus } from '../post/api';
import { useReel, useReels, type ReelTab } from './api';
import { ReelList } from './reel-list';

const tabs: ReelTab[] = ['all', 'friends'];

export function ReelsPage() {
  const { t } = useTranslation('reels');
  const { id } = useParams<{ id?: string }>();
  const [tab, setTab] = useState<ReelTab>('all');
  const [isMuted, setIsMuted] = useState(true); // a browser starts a video by itself only without sound
  const first = useReel(id);
  const list = useReels(tab);

  if (isStatus(first.error, 404)) return <NotFoundPage />;
  const start = tab === 'all' ? first.data : undefined; // the reel of the link belongs to the first tab
  const loaded = list.data?.pages.flatMap((part) => part.items) ?? [];
  const reels = withoutRepeats(start ? [start, ...loaded] : loaded);
  const isWaiting = first.isLoading || (list.isLoading && !start);
  const error = first.error ?? (reels.length === 0 ? list.error : null);

  return (
    // On a phone it covers everything above the menu at the bottom.
    <section aria-label={t('title')} className="dark-on-phone fixed inset-x-0 top-0 bottom-[calc(2.8125rem+env(safe-area-inset-bottom))] z-20 bg-bg text-text md:relative md:inset-auto md:z-0 md:h-dvh">
      <h1 className="sr-only">{t('title')}</h1>
      <div role="group" aria-label={t('tabs.name')} className="always-dark pointer-events-none absolute inset-x-0 top-0 z-10 flex justify-center gap-5 pt-[max(0.75rem,env(safe-area-inset-top))] md:pt-7">
        {tabs.map((name) => (
          <button key={name} type="button" aria-pressed={name === tab} onClick={() => setTab(name)}
            className={`on-video pointer-events-auto cursor-pointer px-1 py-1 text-base font-semibold ${name === tab ? 'text-text' : 'text-text opacity-60 hover:opacity-80'}`}>
            {t(`tabs.${name}`)}
          </button>
        ))}
      </div>

      {/* The list waits for the reel of the link: it must be the first one. */}
      {reels.length > 0 && !first.isLoading && !first.error && (
        <ReelList key={`${tab} ${id ?? ''}`} reels={reels} place={start ? null : tab} loadedAt={Math.max(list.dataUpdatedAt, first.dataUpdatedAt)}
          isMuted={isMuted} onMute={setIsMuted}
          hasMore={list.hasNextPage} isLoadingMore={list.isFetching} hasFailed={list.isError && !list.isFetching}
          onMore={() => void (list.data ? list.fetchNextPage() : list.refetch())} />
      )}
      {isWaiting && (
        <Middle>
          <p role="status">
            <LoaderCircle aria-hidden className="size-8 animate-spin text-muted" />
            <span className="sr-only">{t('loading')}</span>
          </p>
        </Middle>
      )}
      {!isWaiting && error && (
        <Middle>
          <EmptyState icon={CircleAlert} title={t('failed')}>
            <button type="button" className={mainButton} onClick={() => void (first.error ? first.refetch() : list.refetch())}>{t('retry')}</button>
          </EmptyState>
        </Middle>
      )}
      {!isWaiting && !error && reels.length === 0 && (
        <Middle>
          <EmptyState icon={ReelsIcon} title={t(`empty.${tab}`)}>
            {tab === 'all' && <Link href="/create" className={mainButton}>{t('create')}</Link>}
          </EmptyState>
        </Middle>
      )}
    </section>
  );
}

const Middle = ({ children }: { children: ReactNode }) => (
  <div className="flex h-full items-center justify-center px-6 text-center">{children}</div>
);

/** The reel of the link is also somewhere in the list, and a new reel can move the parts. The first one stays. */
const withoutRepeats = <T extends { post: { id: string } }>(reels: T[]): T[] =>
  reels.filter((reel, index) => reels.findIndex((other) => other.post.id === reel.post.id) === index);
