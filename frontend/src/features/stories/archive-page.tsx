'use client';

// /stories/archive: my stories older than 24 hours. Only I can open it.
import { History, LoaderCircle, Play } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { quietButton } from '../../shared/ui/button-style';
import { EmptyState } from '../../shared/ui/empty-state';
import { useMe } from '../auth/use-me';
import { postDate } from '../post/api';
import { useArchive, type Story, type StoryGroup } from './api';
import { StoryViewer } from './story-viewer';

export function ArchivePage() {
  const { t } = useTranslation('stories');
  return (
    <>
      <h1 className="mb-1 text-2xl font-bold">{t('archive.title')}</h1>
      <p className="mb-5 text-sm text-muted">{t('archive.about')}</p>
      <Archive />
    </>
  );
}

function Archive() {
  const { t } = useTranslation('stories');
  const me = useMe();
  const { data, error, isFetching, hasNextPage, isFetchingNextPage, fetchNextPage, refetch } = useArchive();
  const [opened, setOpened] = useState<{ group: StoryGroup; story: number } | null>(null);
  const stories = data?.pages.flatMap((page) => page.items);

  if (!stories && isFetching) {
    return (
      <p role="status" className="flex items-center justify-center gap-3 py-20 text-muted">
        <LoaderCircle aria-hidden className="size-5 animate-spin" />
        {t('loading')}
      </p>
    );
  }
  if (!stories || !me) {
    return (
      <div role="alert" className="flex flex-col items-center gap-3 py-20 text-muted">
        {t('archive.failed')}
        <button type="button" className={quietButton} onClick={() => void refetch()}>{t('retry')}</button>
      </div>
    );
  }
  if (stories.length === 0) return <EmptyState icon={History} heading="h2" title={t('archive.empty')} />;

  const open = (story: number) => setOpened({ group: { author: me, isMe: true, hasUnseen: false, stories }, story });
  return (
    <>
      <ul className="grid grid-cols-3 gap-1">
        {stories.map((story, i) => <li key={story.id}><Tile story={story} onOpen={() => open(i)} /></li>)}
      </ul>
      {error && !isFetching && <p role="alert" className="pt-3 text-center text-sm text-muted">{t('archive.failed')}</p>}
      {hasNextPage && (
        <button type="button" disabled={isFetchingNextPage} onClick={() => void fetchNextPage()} className={`my-3 w-full ${quietButton}`}>
          {t('archive.more')}
        </button>
      )}
      {opened && <StoryViewer groups={[opened.group]} start={0} startStory={opened.story} onClose={() => setOpened(null)} />}
    </>
  );
}

function Tile({ story: { media, createdAt }, onOpen }: { story: Story; onOpen: () => void }) {
  const { t } = useTranslation('stories');
  const picture = 'size-full object-cover';
  const date = postDate(createdAt);
  return (
    <button type="button" aria-label={t('archive.open', { date })} onClick={onOpen}
      className="relative block aspect-[9/16] w-full cursor-pointer overflow-hidden bg-surface hover:opacity-85">
      {media.kind === 'IMAGE'
        ? <img src={media.url} alt="" loading="lazy" className={picture} />
        : <video src={media.url} aria-hidden muted playsInline preload="metadata" tabIndex={-1} className={picture} />}
      {media.kind === 'VIDEO' && <Play aria-hidden className="absolute top-1.5 right-1.5 size-6 rounded-full bg-bg p-1 text-text" />}
      <span className="absolute inset-x-1 bottom-1.5 rounded-full bg-bg py-0.5 text-center text-[11px] text-text">{date}</span>
    </button>
  );
}
