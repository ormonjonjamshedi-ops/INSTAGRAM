// One notification: who, what, when, and the picture of the post. The whole line is one link.
import Link from 'next/link';
import { useTranslation } from 'react-i18next';
import { Avatar } from '../../shared/ui/avatar';
import { shortTime } from '../comments/short-time';
import { postDate, postPath } from '../post/api';
import { profilePath } from '../profile/use-profile';
import type { Notification } from './api';

export function NotificationItem({ item, isNew }: { item: Notification; isNew: boolean }) {
  const { t } = useTranslation(['notifications', 'comments']);
  const { actor, post, text, createdAt } = item;
  const { unit, number } = shortTime(createdAt);
  return (
    <Link href={addressOf(item)} className={`flex items-center gap-3 rounded-lg p-3 ${isNew ? 'bg-surface' : ''} hover:bg-surface`}>
      <Avatar url={actor.avatarUrl} className="size-11" />
      <span className="min-w-0 flex-1 text-sm">
        <span className="line-clamp-3 wrap-anywhere">
          <b className="font-semibold">{actor.username}</b> {t(`text.${item.type}`)}{text !== null && `: ${text}`}
        </span>
        <time dateTime={createdAt} title={postDate(createdAt)} className="text-xs text-muted">{t(`comments:time.${unit}`, { number })}</time>
      </span>
      {post?.cover && <Cover {...post.cover} />}
      {isNew && <span role="img" aria-label={t('new')} title={t('new')} className="size-2 shrink-0 rounded-full bg-accent" />}
    </Link>
  );
}

function Cover({ kind, url }: { kind: 'IMAGE' | 'VIDEO'; url: string }) {
  const style = 'size-11 shrink-0 rounded-sm bg-surface object-cover';
  if (kind === 'IMAGE') return <img src={url} alt="" loading="lazy" className={style} />;
  return <video src={url} aria-hidden muted playsInline preload="metadata" tabIndex={-1} className={style} />;
}

/** Where does the notification lead? */
function addressOf({ type, actor, post }: Notification): string {
  if (type === 'FOLLOW_REQUEST') return '/notifications/requests';
  if (!post) return profilePath(actor.username);
  return type === 'POST_LIKE' ? postPath(post.id) : `${postPath(post.id)}#comments`;
}
