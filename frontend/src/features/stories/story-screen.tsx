// One open story: the lines of time, the author, the photo or the video, and the buttons.
import { CircleAlert, Eye, LoaderCircle, Pause, Play, Trash2, Volume2, VolumeX, X } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Avatar } from '../../shared/ui/avatar';
import { quietButton } from '../../shared/ui/button-style';
import { postDate } from '../post/api';
import { DeleteQuestion } from '../post/delete-question';
import { ReelShare } from '../reels/reel-share';
import { profilePath } from '../profile/use-profile';
import { useDeleteStory, type Story, type StoryGroup } from './api';
import { StoryFooter } from './story-footer';
import { ViewersList } from './viewers-list';

const PHOTO_TIME = 5000; // milliseconds
const STEP = 100;

type StoryScreenProps = {
  group: StoryGroup;
  story: Story;
  isFirst: boolean; // there is nothing before it
  isPaused: boolean;
  onPause: (isPaused: boolean) => void;
  isMuted: boolean;
  onMute: (isMuted: boolean) => void;
  onSeen: () => void; // the file is on the screen
  onLike: (storyId: string, isLiked: boolean) => void;
  onGo: (step: 1 | -1) => void;
  onDeleted: (storyId: string) => void;
  onClose: () => void;
};

const iconButton = 'cursor-pointer rounded-full p-1.5 hover:opacity-70';

export function StoryScreen({ group, story, isFirst, isPaused, onPause, isMuted, onMute, onSeen, onLike, onGo, onDeleted, onClose }: StoryScreenProps) {
  const { t } = useTranslation('stories');
  const [file, setFile] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [attempt, setAttempt] = useState(0); // a new number loads the file again
  const [progress, setProgress] = useState(0); // from 0 to 1
  const [panel, setPanel] = useState<'viewers' | 'delete' | 'share' | null>(null);
  const [isWriting, setIsWriting] = useState(false);
  const [isSent, setIsSent] = useState(false); // the story has gone to other people
  const isVideo = story.media.kind === 'VIDEO';
  const isRunning = file === 'ready' && !isPaused && panel === null && !isWriting;

  // The clock of a photo. A video has its own.
  useEffect(() => {
    if (!isRunning || isVideo) return;
    const timer = setInterval(() => setProgress((old) => Math.min(1, old + STEP / PHOTO_TIME)), STEP);
    return () => clearInterval(timer);
  }, [isRunning, isVideo]);

  // The newest onGo, without starting the effect below again.
  const goOn = useRef(onGo);
  useEffect(() => { goOn.current = onGo; });
  const isOver = progress >= 0.999; // a sum of many small parts is not exactly 1
  useEffect(() => {
    if (isOver && !isVideo) goOn.current(1);
  }, [isOver, isVideo]);

  function onReady() {
    if (file === 'ready') return;
    setFile('ready');
    onSeen();
  }

  function retry() {
    setFile('loading');
    setAttempt(attempt + 1);
  }

  const name = { name: group.author.username };
  const side = 'absolute inset-y-0 w-1/3 cursor-pointer -outline-offset-2!'; // no arrow is drawn: the side itself is the button
  return (
    <div className="mx-auto flex h-full max-w-[480px] flex-col gap-3 px-3 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
      <div aria-hidden className="flex gap-1">
        {group.stories.map(({ id }, i) => {
          const current = group.stories.indexOf(story);
          const part = i === current ? progress : Number(i < current);
          return (
            <span key={id} className="h-0.5 flex-1 overflow-hidden rounded-full bg-border">
              <span className="block h-full bg-text" style={{ width: `${part * 100}%` }} />
            </span>
          );
        })}
      </div>

      <header className="flex items-center gap-1">
        <Link href={profilePath(group.author.username)} onClick={onClose} className="flex min-w-0 flex-1 items-center gap-2.5">
          <Avatar url={group.author.avatarUrl} className="size-9" />
          <span className="min-w-0 text-sm">
            <b className="block truncate font-semibold">{group.author.username}</b>
            <time dateTime={story.createdAt} className="block text-xs text-muted">{postDate(story.createdAt)}</time>
          </span>
        </Link>
        {isVideo && (
          <button type="button" aria-label={isMuted ? t('soundOn') : t('soundOff')} onClick={() => onMute(!isMuted)} className={iconButton}>
            {isMuted ? <VolumeX aria-hidden className="size-6" /> : <Volume2 aria-hidden className="size-6" />}
          </button>
        )}
        <button type="button" aria-label={isPaused ? t('play') : t('pause')} onClick={() => onPause(!isPaused)} className={iconButton}>
          {isPaused ? <Play aria-hidden className="size-6" /> : <Pause aria-hidden className="size-6" />}
        </button>
        <button type="button" aria-label={t('close')} onClick={onClose} className={iconButton}>
          <X aria-hidden className="size-6" />
        </button>
      </header>

      <div className="relative min-h-0 flex-1 overflow-hidden rounded-xl bg-surface">
        {file !== 'failed' && !isVideo && (
          <img key={attempt} src={story.media.url} alt={t('photo', name)} onLoad={onReady} onError={() => setFile('failed')} className="size-full object-contain" />
        )}
        {file !== 'failed' && isVideo && (
          <StoryVideo key={attempt} url={story.media.url} label={t('video', name)} isRunning={isRunning} isMuted={isMuted}
            onReady={onReady} onFailed={() => setFile('failed')} onProgress={setProgress} onEnd={() => onGo(1)} onBlocked={() => onPause(true)} />
        )}
        {file === 'loading' && (
          <p role="status" className="absolute inset-0 flex items-center justify-center">
            <LoaderCircle aria-hidden className="size-8 animate-spin text-muted" />
            <span className="sr-only">{t('loading')}</span>
          </p>
        )}
        {!isFirst && (
          <button type="button" aria-label={t('previous')} onClick={() => onGo(-1)} className={`left-0 ${side}`} />
        )}
        <button type="button" aria-label={t('next')} onClick={() => onGo(1)} className={`right-0 ${side}`} />
        {file === 'failed' && (
          <div role="alert" className="absolute inset-x-1/4 top-1/3 flex flex-col items-center gap-3 text-center text-sm">
            <CircleAlert aria-hidden className="size-8" />
            {t('fileFailed')}
            <button type="button" onClick={retry} className={quietButton}>{t('retry')}</button>
          </div>
        )}
        {panel === 'viewers' && <ViewersList storyId={story.id} onClose={() => setPanel(null)} onLeave={onClose} />}
      </div>

      {!group.isMe && (
        <StoryFooter story={story} authorId={group.author.id} isSent={isSent} isWriting={isWriting} onWriting={setIsWriting}
          onLike={(isLiked) => onLike(story.id, isLiked)} onShare={() => { setIsSent(false); setPanel('share'); }} />
      )}
      {panel === 'share' && <ReelShare what={{ storyId: story.id }} onClose={() => setPanel(null)} onSent={() => { setPanel(null); setIsSent(true); }} />}
      {group.isMe && (panel === 'delete'
        ? <DeleteStory storyId={story.id} onDeleted={onDeleted} onCancel={() => setPanel(null)} />
        : (
          <footer className="flex justify-between gap-2">
            <button type="button" aria-expanded={panel === 'viewers'} onClick={() => setPanel(panel === 'viewers' ? null : 'viewers')} className={`flex items-center gap-2 ${quietButton}`}>
              <Eye aria-hidden className="size-4" />
              {t('viewers.open', { number: story.viewCount ?? 0 })}
            </button>
            <button type="button" onClick={() => setPanel('delete')} className={`flex items-center gap-2 ${quietButton}`}>
              <Trash2 aria-hidden className="size-4" />
              {t('deleting.open')}
            </button>
          </footer>
        ))}
    </div>
  );
}

type StoryVideoProps = {
  url: string;
  label: string;
  isRunning: boolean;
  isMuted: boolean;
  onReady: () => void;
  onFailed: () => void;
  onProgress: (part: number) => void;
  onEnd: () => void;
  onBlocked: () => void; // the browser does not let the video start
};

function StoryVideo({ url, label, isRunning, isMuted, onReady, onFailed, onProgress, onEnd, onBlocked }: StoryVideoProps) {
  const video = useRef<HTMLVideoElement>(null);
  const blocked = useRef(onBlocked);
  useEffect(() => { blocked.current = onBlocked; });

  useEffect(() => {
    const player = video.current!;
    if (!isRunning) return player.pause();
    player.play().catch((error: Error) => {
      // AbortError only means that we have paused or left the video before it could start.
      if (error.name !== 'AbortError') blocked.current();
    });
  }, [isRunning]);

  return (
    <video ref={video} src={url} aria-label={label} muted={isMuted} playsInline preload="auto" className="size-full object-contain"
      onCanPlay={onReady} onError={onFailed} onEnded={onEnd}
      onTimeUpdate={({ currentTarget: { currentTime, duration } }) => { if (duration > 0) onProgress(currentTime / duration); }} />
  );
}

function DeleteStory({ storyId, onDeleted, onCancel }: { storyId: string; onDeleted: (storyId: string) => void; onCancel: () => void }) {
  const { t } = useTranslation('stories');
  const { mutate, isPending, isError } = useDeleteStory(onDeleted);
  return (
    <DeleteQuestion question={t('deleting.question')} yes={t('deleting.yes')} cancel={t('deleting.cancel')}
      error={isError && t('deleting.failed')} isPending={isPending} onYes={() => mutate(storyId)} onCancel={onCancel} />
  );
}
