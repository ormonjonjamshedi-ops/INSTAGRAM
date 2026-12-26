'use client';

// /reels: short videos over the whole screen, one after another. /reels/<id> begins with that reel.
import { CircleAlert, LoaderCircle } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { mainButton } from '../../shared/ui/button-style';
import { EmptyState } from '../../shared/ui/empty-state';
import { ReelsIcon } from '../../shared/ui/icons';
import { NotFoundPage } from '../../shell/not-found-page';
import { adAfter, adsFor, useEnough, useReelAds } from '../ads/api';
import { useMe } from '../auth/use-me';
import { isStatus, type PostView } from '../post/api';
import { useReel, useReels, type ReelTab, type ReelView } from './api';
import { arrange, useMarks } from './interests';
import { normalPlayback } from './playback';
import { ReelList } from './reel-list';

const NOTE_TIME = 5000; // ms
const tabs: ReelTab[] = ['all', 'friends'];

export function ReelsPage() {
  const { id } = useParams<{ id?: string }>();
  return <ReelsScreen key={id} id={id} />; // another link begins from the start
}

function ReelsScreen({ id }: { id: string | undefined }) {
  const { t } = useTranslation('reels');
  const [tab, setTab] = useState<ReelTab>('all');
  const [isMuted, setIsMuted] = useState(true); // a browser starts a video by itself only without sound
  const [playback, setPlayback] = useState(normalPlayback);
  const { marks, add, remove } = useMarks(useMe()?.id ?? ''); // the page opens only for a user
  const [seen, setSeen] = useState<string[]>([]); // the reels passed before the last mark
  const [keepsLink, setKeepsLink] = useState(true); // a link opens also a reel that I have hidden before
  const [note, setNote] = useState<{ postId: string; isGood: boolean } | null>(null);
  const first = useReel(id);
  const list = useReels(tab);
  const adList = useReelAds(tab === 'all');

  useEffect(() => {
    if (!note) return;
    const timer = setTimeout(() => setNote(null), NOTE_TIME);
    return () => clearTimeout(timer);
  }, [note]);

  const start = tab === 'all' ? first.data : undefined; // the reel of the link belongs to the first tab
  const parts = list.data?.pages.map((part) => part.items) ?? [];
  const usual = arrange(start ? [[start], ...parts] : parts, marks, seen, keepsLink ? id : undefined);
  // Two more than needed: an ad that comes late would move the reel under the finger.
  const ads = useEnough(adList, adsFor(usual.length) + 2, idOf).filter(({ post }) => marks[post.id]?.isGood !== false);
  const reels = tab === 'all' ? withAds(usual, ads) : usual;

  if (isStatus(first.error, 404)) return <NotFoundPage />;
  const isWaiting = first.isLoading || adList.isLoading || (list.isLoading && !start);
  const hasList = reels.length > 0 || list.hasNextPage; // the whole first part may be hidden
  const error = first.error ?? (!hasList ? list.error : null);

  function mark(post: PostView, isGood: boolean | null, passed: string[]) {
    setSeen(passed);
    if (post.id === id && isGood === false) setKeepsLink(false);
    if (isGood === null) remove(post.id);
    else add(post, isGood);
    setNote(isGood === null ? null : { postId: post.id, isGood });
  }

  return (
    // On a phone it covers everything above the menu at the bottom.
    <section aria-label={t('title')} className="group/reels dark-on-phone fixed inset-x-0 top-0 bottom-[calc(2.8125rem+env(safe-area-inset-bottom))] z-20 bg-bg text-text md:relative md:inset-auto md:z-0 md:h-dvh">
      <h1 className="sr-only">{t('title')}</h1>
      <div role="group" aria-label={t('tabs.name')} className="group-has-[[data-small]]/reels:invisible always-dark pointer-events-none absolute inset-x-0 top-0 z-10 flex justify-center gap-5 pt-[max(0.75rem,env(safe-area-inset-top))] md:pt-7">
        {tabs.map((name) => (
          <button key={name} type="button" aria-pressed={name === tab} onClick={() => { setTab(name); setSeen([]); }}
            className={`on-video pointer-events-auto cursor-pointer px-1 py-1 text-base font-semibold ${name === tab ? 'text-text' : 'text-text opacity-60 hover:opacity-80'}`}>
            {t(`tabs.${name}`)}
          </button>
        ))}
      </div>

      {/* The list waits for the reel of the link, it must be the first one, and for the ads. */}
      {hasList && !first.isLoading && !adList.isLoading && !first.error && (
        <ReelList key={`${tab} ${id ?? ''}`} reels={reels} place={start ? null : tab} loadedAt={Math.max(list.dataUpdatedAt, first.dataUpdatedAt)}
          isMuted={isMuted} onMute={setIsMuted} playback={playback} onPlayback={setPlayback}
          linkId={id} marks={marks} onMark={mark}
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
      {!isWaiting && !error && !hasList && (
        <Middle>
          <EmptyState icon={ReelsIcon} title={t(`empty.${tab}`)}>
            {tab === 'all' && <Link href="/create" className={mainButton}>{t('create')}</Link>}
          </EmptyState>
        </Middle>
      )}
      {note && (
        <p role="status" className="always-dark absolute inset-x-0 bottom-24 z-20 mx-auto flex w-max max-w-[90%] items-center gap-4 rounded-lg bg-surface px-4 py-3 text-sm text-text">
          {note.isGood ? t('interest.more') : t('interest.hidden')}
          <button type="button" onClick={() => { remove(note.postId); setNote(null); }} className="cursor-pointer font-semibold hover:opacity-70">{t('interest.undo')}</button>
        </p>
      )}
    </section>
  );
}

const idOf = (reel: ReelView) => reel.post.id;
const withAds = (reels: ReelView[], ads: ReelView[]): ReelView[] => reels.flatMap((reel, i) => {
  const ad = ads[adAfter(i + 1)];
  return ad ? [reel, { ...ad, isAd: true }] : [reel];
});

const Middle = ({ children }: { children: ReactNode }) => (
  <div className="flex h-full items-center justify-center px-6 text-center">{children}</div>
);
