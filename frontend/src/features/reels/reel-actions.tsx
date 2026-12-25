// The column of buttons: like, comments, repost, share, save, more. On a phone it lies over the video.
import { Bookmark, Ellipsis, MessageCircle, Send } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { HeartButton } from '../likes/heart-button';
import type { PostView } from '../post/api';
import { useRepost } from '../reposts/api';
import { RepostIcon } from '../reposts/repost-icon';
import { useSave } from '../saves/api';
import { reelPath } from './api';
import type { ReelWindow } from './reel';

const NOTE_TIME = 3000; // ms
const number = 'text-xs font-semibold';

type ReelActionsProps = { post: PostView; onLike: () => void; onOpen: (window: ReelWindow) => void };

export function ReelActions({ post, onLike, onOpen }: ReelActionsProps) {
  const { t } = useTranslation(['reels', 'likes', 'reposts', 'saves', 'post']);
  const { counts, viewer } = post;
  const repost = useRepost(post);
  const save = useSave(post.id, viewer.saved);
  const [shared, setShared] = useState<'done' | 'failed' | null>(null);

  useEffect(() => {
    if (!shared) return;
    const timer = setTimeout(() => setShared(null), NOTE_TIME);
    return () => clearTimeout(timer);
  }, [shared]);

  async function share() {
    try {
      // An old browser or a site without https has no clipboard. Then this line fails too.
      await navigator.clipboard.writeText(window.location.origin + reelPath(post.id));
      setShared('done');
    } catch {
      setShared('failed');
    }
  }

  const isRepostOff = !viewer.reposted && !viewer.canRepost; // my own post or a private account
  const repostName = isRepostOff ? t('reposts:off') : viewer.reposted ? t('reposts:cancel') : t('reposts:add');
  const saveName = viewer.saved ? t('saves:remove') : t('saves:save');
  return (
    <div className="on-video absolute right-1 bottom-5 z-10 flex w-13 flex-col items-center gap-3.5 md:static md:pb-2">
      <div className="flex flex-col items-center">
        <HeartButton liked={viewer.liked} name={t(viewer.liked ? 'likes:remove' : 'likes:add', { number: counts.likes })} onPress={onLike} heartSize="size-7" className="p-1" />
        <button type="button" onClick={() => onOpen('likers')} aria-haspopup="dialog" aria-label={t('reels:likers.open', { number: counts.likes })}
          className={`cursor-pointer px-2 hover:opacity-70 ${number}`}>{counts.likes}</button>
      </div>
      <Action name={t('likes:comments', { number: counts.comments })} onPress={() => onOpen('comments')} opensWindow count={counts.comments}>
        <MessageCircle aria-hidden className="size-7" />
      </Action>
      <Action name={repostName} onPress={repost.press} isOff={isRepostOff} isOn={viewer.reposted} count={counts.reposts}>
        <RepostIcon reposted={viewer.reposted} className="size-7" />
      </Action>
      <Action name={t('post:share.button')} onPress={() => void share()}><Send aria-hidden className="size-7" /></Action>
      <Action name={saveName} onPress={save.press}><Bookmark aria-hidden className={`size-7 ${viewer.saved ? 'fill-current' : ''}`} /></Action>
      <Action name={t('reels:menu.open')} onPress={() => onOpen('menu')} opensWindow><Ellipsis aria-hidden className="size-7" /></Action>

      {shared === 'done' && <Note role="status">{t('post:share.done')}</Note>}
      {shared === 'failed' && <Note role="alert">{t('post:share.failed')}</Note>}
      {repost.isError && <Note role="alert">{t('reposts:failed')}</Note>}
      {save.isError && <Note role="alert">{t('saves:failed')}</Note>}
    </div>
  );
}

type ActionProps = {
  name: string;
  onPress: () => void;
  children: ReactNode;
  count?: number;
  opensWindow?: boolean;
  isOff?: boolean;
  isOn?: boolean; // only for a button that stays pressed
};

function Action({ name, onPress, children, count, opensWindow, isOff, isOn }: ActionProps) {
  return (
    <button type="button" onClick={onPress} disabled={isOff} aria-label={name} title={name} aria-pressed={isOn} aria-haspopup={opensWindow ? 'dialog' : undefined}
      className="flex cursor-pointer flex-col items-center p-1 hover:opacity-70 disabled:cursor-not-allowed disabled:opacity-40">
      {children}
      {count !== undefined && <span className={number}>{count}</span>}
    </button>
  );
}

/** A short message to the left of the buttons. */
const Note = ({ role, children }: { role: 'status' | 'alert'; children: ReactNode }) => (
  <p role={role} className="absolute right-full bottom-10 w-max max-w-56 rounded-lg bg-surface px-3 py-2 text-sm text-text">{children}</p>
);
