// One comment or one reply: who, when, the text and the buttons.
import { Heart } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Avatar } from '../../shared/ui/avatar';
import { mainButton, quietButton } from '../../shared/ui/button-style';
import { postDate } from '../post/api';
import { profilePath } from '../profile/use-profile';
import { useDeleteComment, useLikeComment, type CommentView } from './api';

type CommentItemProps = {
  postId: string;
  comment: CommentView;
  canReact: boolean; // may I like and reply?
  onReply: (comment: CommentView) => void;
};

export function CommentItem({ postId, comment, canReact, onReply }: CommentItemProps) {
  const { t } = useTranslation('comments');
  const [isAsking, setIsAsking] = useState(false); // "delete it?"
  const { author, viewer } = comment;
  const smallButton = 'cursor-pointer py-1 font-semibold hover:opacity-70';

  return (
    <div className="flex gap-3 text-sm">
      <Avatar url={author.avatarUrl} className="size-8" />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline gap-x-2">
          <Link href={profilePath(author.username)} className="min-w-0 truncate font-semibold hover:opacity-70">{author.username}</Link>
          <time dateTime={comment.createdAt} className="text-xs text-muted">{postDate(comment.createdAt)}</time>
        </div>
        <p className="wrap-anywhere whitespace-pre-line">{comment.text}</p>
        <div className="flex flex-wrap items-center gap-x-4 text-xs text-muted">
          <Likes postId={postId} comment={comment} canReact={canReact} />
          {canReact && <button type="button" onClick={() => onReply(comment)} className={smallButton}>{t('reply')}</button>}
          {viewer.canDelete && !isAsking && (
            <button type="button" onClick={() => setIsAsking(true)} className={smallButton}>{t('deleting.open')}</button>
          )}
        </div>
        {isAsking && <DeleteQuestion postId={postId} comment={comment} onClose={() => setIsAsking(false)} />}
      </div>
    </div>
  );
}

function Likes({ postId, comment, canReact }: Omit<CommentItemProps, 'onReply'>) {
  const { t } = useTranslation('comments');
  const { press, isError } = useLikeComment(postId, comment);
  const { liked } = comment.viewer;
  const number = comment.counts.likes;
  // My own like can always be taken back.
  if (!canReact && !liked) return <span className="py-1">{t('likes.number', { number })}</span>;
  return (
    <>
      <button type="button" onClick={press} aria-label={liked ? t('likes.remove', { number }) : t('likes.add', { number })}
        className="flex cursor-pointer items-center gap-1 py-1 font-semibold hover:opacity-70">
        <Heart aria-hidden className={`size-4 ${liked ? 'fill-current text-text' : ''}`} />
        {number}
      </button>
      {isError && <span role="alert">{t('actionFailed')}</span>}
    </>
  );
}

function DeleteQuestion({ postId, comment, onClose }: { postId: string; comment: CommentView; onClose: () => void }) {
  const { t } = useTranslation('comments');
  const { mutate, isPending, isError } = useDeleteComment(postId, comment);
  return (
    <div className="py-2">
      <p className="mb-3">{comment.counts.replies > 0 ? t('deleting.questionWithReplies') : t('deleting.question')}</p>
      {isError && <p role="alert" className="mb-3 font-semibold">{t('actionFailed')}</p>}
      <div className="flex flex-wrap gap-3">
        <button type="button" disabled={isPending} onClick={() => mutate()} className={mainButton}>{t('deleting.yes')}</button>
        <button type="button" disabled={isPending} onClick={onClose} className={quietButton}>{t('cancel')}</button>
      </div>
    </div>
  );
}
