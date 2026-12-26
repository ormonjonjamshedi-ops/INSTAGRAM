// "More": the sound, the playback, why I see this reel, "interested", "not interested", the page of the post.
// The owner also has "Edit" and "Delete".
import { AudioLines, ChevronRight, CircleCheck, CirclePlay, CircleX, ExternalLink, Flag, Info, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Avatar } from '../../shared/ui/avatar';
import { postPath, type PostView } from '../post/api';
import { OwnerActions } from '../post/owner-actions';
import { ReelGrid } from '../post/post-grid';
import { profilePath } from '../profile/use-profile';
import { ReportDialog } from '../reports/report-dialog';
import type { ReelView } from './api';
import { speeds, type Playback } from './playback';
import { SmallWindow } from './reel-window';

export type ReelInterest = {
  isMarked: boolean; // I have pressed "interested" on this reel
  isWanted: boolean; // it is like the reels I have marked so
  isFromLink: boolean;
  onInterested: () => void; // a second press takes the mark back
  onNotInterested: () => void;
};
type ReelMenuProps = {
  reel: ReelView;
  post: PostView; // the newest look of reel.post
  interest: ReelInterest;
  playback: Playback;
  onPlayback: (playback: Playback) => void;
  onClose: () => void;
};
type Panel = 'main' | 'audio' | 'playback' | 'why' | 'report';

export function ReelMenu({ reel, post, interest, playback, onPlayback, onClose }: ReelMenuProps) {
  const { t } = useTranslation(['reels', 'moderation', 'ads']);
  const [panel, setPanel] = useState<Panel>('main');
  const { author, viewer } = post;
  const back = () => setPanel('main');

  if (panel === 'report') return <ReportDialog kind="POST" id={post.id} onClose={onClose} />;
  if (panel === 'audio') {
    return (
      <SmallWindow title={t('audio.original')} onClose={onClose} onBack={back} height="h-[70dvh]">
        {/* A press on a reel or on the author opens another place, so the window closes. */}
        <div onClick={(event) => { if ((event.target as Element).closest('a')) onClose(); }}>
          <Link href={profilePath(author.username)} className="flex items-center gap-3 py-3 hover:opacity-70">
            <Avatar url={author.avatarUrl} className="size-12" />
            <span className="min-w-0 text-sm">
              <b className="block truncate font-semibold">{author.username}</b>
              <span className="block truncate text-muted">{t('audio.about')}</span>
            </span>
          </Link>
          <h3 className="py-2 text-sm font-semibold">{t('audio.reels', { name: author.username })}</h3>
          <ReelGrid username={author.username} />
        </div>
      </SmallWindow>
    );
  }
  if (panel === 'playback') {
    return (
      <SmallWindow title={t('playback.title')} onClose={onClose} onBack={back}>
        <fieldset className="py-3">
          <legend className="pb-2 text-sm font-semibold">{t('playback.speed')}</legend>
          <div className="flex gap-2">
            {speeds.map((speed) => (
              <label key={speed} className="flex-1 cursor-pointer rounded-lg border border-border py-2 text-center text-sm font-semibold hover:bg-surface has-checked:border-text has-checked:bg-surface has-focus-visible:outline-2 has-focus-visible:outline-accent">
                <input type="radio" name="speed" className="sr-only" checked={speed === playback.speed} onChange={() => onPlayback({ ...playback, speed })} />
                {t('playback.times', { speed })}
              </label>
            ))}
          </div>
        </fieldset>
        <label className="flex cursor-pointer items-center justify-between gap-4 py-3 text-sm">
          <span>
            <b className="block font-semibold">{t('playback.goesOn')}</b>
            <span className="text-muted">{t('playback.goesOnAbout')}</span>
          </span>
          <input type="checkbox" role="switch" checked={playback.goesOn} onChange={() => onPlayback({ ...playback, goesOn: !playback.goesOn })} className="size-5 shrink-0 cursor-pointer accent-accent" />
        </label>
      </SmallWindow>
    );
  }
  if (panel === 'why') {
    return (
      <SmallWindow title={t('why.title')} onClose={onClose} onBack={back}>
        <ul className="list-disc space-y-2 py-3 pl-5 text-sm">
          {reel.isAd && <li>{t('ads:why')}</li>}
          {interest.isFromLink && <li>{t('why.link')}</li>}
          {viewer.isOwner && <li>{t('why.mine')}</li>}
          {reel.followState === 'following' && <li>{t('why.following', { name: author.username })}</li>}
          {reel.likedBy.length > 0 && <li>{t('why.liked', { names: reel.likedBy.map((person) => person.username).join(', ') })}</li>}
          {interest.isWanted && <li>{t('why.interested')}</li>}
          {!viewer.isOwner && !reel.isAd && reel.followState !== 'following' && <li>{t('why.open')}</li>}
        </ul>
      </SmallWindow>
    );
  }
  return (
    <SmallWindow title={t('menu.title')} onClose={onClose}>
      <button type="button" onClick={() => setPanel('audio')} className={row}>
        <Avatar url={author.avatarUrl} className="size-9" />
        <span className="min-w-0 flex-1">
          <span className="block truncate">{t('audio.name', { name: author.username })}</span>
          <span className="flex items-center gap-1 text-xs font-normal text-muted"><AudioLines aria-hidden className="size-3.5" />{t('audio.audio')}</span>
        </span>
        <ChevronRight aria-hidden className="size-5 text-muted" />
      </button>
      <hr className={line} />
      <Row icon={CirclePlay} onPress={() => setPanel('playback')} hasMore>{t('playback.title')}</Row>
      <hr className={line} />
      <Row icon={Info} onPress={() => setPanel('why')} hasMore>{t('why.title')}</Row>
      {!viewer.isOwner && (
        <>
          <Row icon={CircleCheck} isOn={interest.isMarked} onPress={() => { interest.onInterested(); onClose(); }}>{t('interest.yes')}</Row>
          <Row icon={CircleX} onPress={() => { onClose(); interest.onNotInterested(); }}>{t('interest.no')}</Row>
          <Row icon={Flag} onPress={() => setPanel('report')}>{t('moderation:report.open')}</Row>
        </>
      )}
      <hr className={line} />
      <Link href={postPath(post.id)} className={row}>
        <ExternalLink aria-hidden className="size-6" />
        {t('menu.post')}
      </Link>
      {viewer.isOwner && <div className="py-2"><OwnerActions post={post} /></div>}
    </SmallWindow>
  );
}

const line = 'my-1 border-border';
const row = 'flex w-full cursor-pointer items-center gap-4 py-3 text-left text-sm font-semibold hover:opacity-70';

type RowProps = { icon: LucideIcon; onPress: () => void; children: ReactNode; hasMore?: boolean; isOn?: boolean };

function Row({ icon: Icon, onPress, children, hasMore, isOn }: RowProps) {
  return (
    <button type="button" onClick={onPress} aria-pressed={isOn} className={row}>
      <Icon aria-hidden className={`size-6 ${isOn ? 'text-accent' : ''}`} />
      <span className="flex-1">{children}</span>
      {hasMore && <ChevronRight aria-hidden className="size-5 text-muted" />}
    </button>
  );
}
