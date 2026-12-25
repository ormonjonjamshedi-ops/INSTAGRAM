// One report: whose it is, why, the thing itself, and the buttons of the admin.
import Link from 'next/link';
import { useTranslation } from 'react-i18next';
import { Avatar } from '../../shared/ui/avatar';
import { mainButton, quietButton } from '../../shared/ui/button-style';
import { CommentPhoto } from '../comments/comment-photo';
import { Carousel } from '../post/carousel';
import { postDate } from '../post/api';
import { profilePath } from '../profile/use-profile';
import type { Decision, ReportView } from './api';

type ReportCardProps = { report: ReportView; isPending: boolean; onDecide: (decision: Decision) => void };

export function ReportCard({ report, isPending, onDecide }: ReportCardProps) {
  const { t } = useTranslation('moderation');
  const { accused, post, comment, kind, status } = report;
  const isGone = kind !== 'USER' && !post && !comment;

  return (
    <article className="flex flex-col gap-3 rounded-xl border border-border p-4 text-sm">
      <header className="flex items-center gap-3">
        <Link href={profilePath(accused.username)} className="flex min-w-0 flex-1 items-center gap-3 hover:opacity-70">
          <Avatar url={accused.avatarUrl} className="size-10" />
          <span className="min-w-0">
            <b className="block truncate font-semibold">{accused.username}</b>
            <span className="block truncate text-muted">{accused.fullName}</span>
          </span>
        </Link>
        <time dateTime={report.createdAt} className="shrink-0 text-xs text-muted">{postDate(report.createdAt)}</time>
      </header>
      <p className="flex flex-wrap gap-2 text-xs font-semibold">
        <span className={tag}>{t(`admin.kind.${kind}`)}</span>
        <span className={tag}>{t(`reasons.${report.reason}`)}</span>
        {status !== 'NEW' && <span className={tag}>{t(`admin.status.${status}`)}</span>}
        {accused.isBanned && <span className={tag}>{t('admin.isBanned')}</span>}
      </p>
      {post && (
        <div className="w-full max-w-72">
          <Carousel files={post.media} />
          {post.caption && <p className="mt-2 wrap-anywhere whitespace-pre-line">{post.caption}</p>}
        </div>
      )}
      {comment && (
        <blockquote className="border-l-2 border-border pl-3">
          <p className="wrap-anywhere whitespace-pre-line">{comment.text}</p>
          {comment.photo && <CommentPhoto photo={comment.photo} by={accused.username} />}
        </blockquote>
      )}
      {isGone && <p className="text-muted">{t('admin.gone')}</p>}
      {status === 'NEW' && (
        <div className="flex flex-wrap gap-2">
          {(post || comment) && <button type="button" disabled={isPending} onClick={() => onDecide('delete')} className={mainButton}>{t('admin.delete.open')}</button>}
          {!accused.isBanned && !accused.isAdmin && (
            <button type="button" disabled={isPending} onClick={() => onDecide('ban')} className={quietButton}>{t('admin.ban.open')}</button>
          )}
          <button type="button" disabled={isPending} onClick={() => onDecide('reject')} className={quietButton}>{t('admin.reject')}</button>
        </div>
      )}
    </article>
  );
}

const tag = 'rounded-full bg-surface px-2.5 py-1';
