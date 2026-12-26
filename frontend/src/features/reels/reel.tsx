// One reel: the video, the author and the text over it, the buttons beside it.
import { Heart } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Avatar } from '../../shared/ui/avatar';
import { ReelComments } from '../comments/reel-comments';
import { useFollow, type FollowState } from '../follow/api';
import { isStatus } from '../post/api';
import { useLike } from '../likes/api';
import { profilePath } from '../profile/use-profile';
import { useFreshPost, type ReelView } from './api';
import { LikersWindow } from './likers-window';
import { ReelActions } from './reel-actions';
import { ReelCaption } from './reel-caption';
import type { Playback } from './playback';
import { ReelMenu, type ReelInterest } from './reel-menu';
import { ReelShare } from './reel-share';
import { ReelVideo } from './reel-video';

export type ReelWindow = 'comments' | 'likers' | 'share' | 'menu';

const NOTE_TIME = 3000; // ms

// The whole video above the sheet with the comments, which is 60dvh high. On a computer the reel has 1rem above and below it.
// `data-small` hides the buttons that would lie over the small video.
const smallVideo = 'absolute top-3 left-1/2 h-[calc(40dvh-1.5rem)] max-w-full -translate-x-1/2 overflow-hidden rounded-xl md:h-[calc(40dvh-3.5rem)]';

type ReelProps = {
  reel: ReelView;
  loadedAt: number;
  isCurrent: boolean;
  isMuted: boolean;
  onMute: (isMuted: boolean) => void;
  playback: Playback;
  onPlayback: (playback: Playback) => void;
  interest: ReelInterest;
  onEnd: () => void; // the video is over and does not begin again
};

export function Reel({ reel, loadedAt, isCurrent, isMuted, onMute, playback, onPlayback, interest, onEnd }: ReelProps) {
  const { t } = useTranslation(['reels', 'likes', 'ads']);
  const post = useFreshPost(reel.post, loadedAt);
  const like = useLike(post);
  const [open, setOpen] = useState<ReelWindow | null>(null);
  const close = () => setOpen(null);
  const frame = useRef<HTMLDivElement>(null);
  const isSmall = open === 'comments'; // the comments take the lower part of the screen
  const [isSent, setIsSent] = useState(false); // a short note after sending to people
  useEffect(() => {
    if (!isSent) return;
    const timer = setTimeout(() => setIsSent(false), NOTE_TIME);
    return () => clearTimeout(timer);
  }, [isSent]);
  const { author } = post;
  const file = post.media[0];
  if (!file) return null;

  return (
    <article aria-label={t('reels:one', { name: author.username })} aria-hidden={!isCurrent} inert={!isCurrent}
      className="relative flex h-full justify-center md:items-end md:gap-4 md:py-4 md:pl-17">
      <div ref={frame} className="always-dark relative h-full w-full overflow-hidden bg-bg text-text md:aspect-[9/16] md:w-auto md:max-w-[calc(100%-5rem)] md:rounded-xl">
        <div data-small={isSmall || undefined} className={isSmall ? smallVideo : 'absolute inset-0'} style={isSmall ? { aspectRatio: file.width / file.height } : undefined}>
          <ReelVideo file={file} label={t('reels:video', { name: author.username })} isCurrent={isCurrent}
            isMuted={isMuted} onMute={onMute} speed={playback.speed}
            isLoop={!playback.goesOn || open !== null} onEnd={onEnd} // an open window keeps its reel
            onLike={() => { if (!post.viewer.liked) like.press(); }} />
        </div>

        <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-linear-to-t from-bg/70 to-transparent px-3 pt-16 pr-16 pb-5 text-sm md:pr-3">
          <div className="on-video flex flex-col items-start gap-2 *:pointer-events-auto">
            {like.error && <p role="alert" className="rounded-lg bg-bg px-3 py-2">{isStatus(like.error, 403) ? t('likes:onlyLook') : t('likes:failed')}</p>}
            {reel.likedBy.length > 0 && (
              <button type="button" onClick={() => setOpen('likers')} className="flex max-w-full cursor-pointer items-center gap-2 text-xs hover:opacity-80">
                <span aria-hidden className="flex -space-x-2">{reel.likedBy.map((person) => <Avatar key={person.id} url={person.avatarUrl} className="size-5" />)}</span>
                <Heart aria-hidden className="size-3.5 shrink-0 fill-current" />
                <span className="truncate">{t('reels:likedBy', { names: reel.likedBy.map((person) => person.username).join(', ') })}</span>
              </button>
            )}
            <div className="flex max-w-full items-center gap-3">
              <Link href={profilePath(author.username)} className="flex min-w-0 items-center gap-2.5 font-semibold hover:opacity-80">
                <Avatar url={author.avatarUrl} className="size-8" />
                <span className="truncate">{author.username}</span>
              </Link>
              {!post.viewer.isOwner && reel.followState !== 'following' && <FollowAuthor id={author.id} name={author.username} followState={reel.followState} />}
            </div>
            {reel.isAd && <span className="text-xs font-semibold">{t('ads:ad')}</span>}
            <ReelCaption post={post} />
          </div>
        </div>
      </div>

      <ReelActions post={post} isSent={isSent} onLike={like.press} onOpen={setOpen} />

      {open === 'comments' && <ReelComments post={post} frame={frame} onClose={close} />}
      {open === 'likers' && <LikersWindow postId={post.id} onClose={close} />}
      {open === 'share' && <ReelShare what={{ postId: post.id }} onClose={close} onSent={() => { close(); setIsSent(true); }} />}
      {open === 'menu' && <ReelMenu reel={reel} post={post} interest={interest} playback={playback} onPlayback={onPlayback} onClose={close} />}
    </article>
  );
}

function FollowAuthor({ id, name, followState }: { id: string; name: string; followState: FollowState }) {
  const { t } = useTranslation('follow');
  const { mutate, isPending, isError } = useFollow({ id, followState });
  const text = t(`state.${followState}`);
  return (
    <>
      <button type="button" disabled={isPending} aria-label={`${text}: ${name}`} onClick={() => mutate()}
        className="shrink-0 cursor-pointer rounded-lg border border-text px-3 py-1 text-xs font-semibold hover:opacity-80 disabled:opacity-50">
        {text}
      </button>
      {isError && <span role="alert" className="text-xs">{t('actionFailed')}</span>}
    </>
  );
}
