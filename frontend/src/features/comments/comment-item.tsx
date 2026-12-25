// One comment or one reply: the photo, the name with the text, a line of small buttons and the heart.
import Link from 'next/link';
import { useContext, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Avatar } from '../../shared/ui/avatar';
import { textButton } from '../../shared/ui/button-style';
import { useMe } from '../auth/use-me';
import { HeartButton } from '../likes/heart-button';
import { postDate } from '../post/api';
import { DeleteQuestion } from '../post/delete-question';
import { LinkedText } from '../post/linked-text';
import { profilePath } from '../profile/use-profile';
import { StoryRing } from '../stories/story-ring';
import { ReportDialog } from '../reports/report-dialog';
import { useDeleteComment, useLikeComment, type CommentView } from './api';
import { CommentMenu } from './comment-menu';
import { CommentPhoto } from './comment-photo';
import { ReelLookContext } from './reel-look';
import { shortTime } from './short-time';

type CommentItemProps = {
  postId: string;
  comment: CommentView;
  canReact: boolean; // may I like and reply?
  onReply: (comment: CommentView) => void;
};

export function CommentItem({ postId, comment, canReact, onReply }: CommentItemProps) {
  const { t } = useTranslation('comments');
  const like = useLikeComment(postId, comment);
  const [isAsking, setIsAsking] = useState(false); // "delete it?"
  const [isReporting, setIsReporting] = useState(false);
  const { author, viewer, createdAt } = comment;
  const isMine = useMe()?.id === author.id;
  const { unit, number: passed } = shortTime(createdAt);
  const number = comment.counts.likes;
  const reel = useContext(ReelLookContext);
  const ring = reel?.rings.get(author.id);
  const canLike = canReact || viewer.liked; // my own like can always be taken back

  const nameStyle = `font-semibold hover:opacity-70 ${reel ? 'min-w-0 truncate text-text' : 'mr-1.5'}`;
  const name = <Link href={profilePath(author.username)} className={nameStyle}>{author.username}</Link>;
  const time = <time dateTime={createdAt} title={postDate(createdAt)}>{t(`time.${unit}`, { number: passed })}</time>;

  return (
    <article className="flex gap-3 text-sm">
      {reel ? (
        // The ring needs a place, so a photo without it is a little bigger.
        <span className="flex size-11 shrink-0 items-center justify-center self-start">
          {ring ? <StoryRing url={author.avatarUrl} look={ring} className="size-8" /> : <Avatar url={author.avatarUrl} className="size-10" />}
        </span>
      ) : <Avatar url={author.avatarUrl} className="size-8" />}
      <div className="min-w-0 flex-1">
        {reel && (
          <p className="flex flex-wrap items-baseline gap-x-1.5 text-xs text-muted">
            {name}
            {time}
            {author.id === reel.authorId && <span>{`• ${t('author')}`}</span>}
          </p>
        )}
        <p className="wrap-anywhere">
          {!reel && name}
          <span className="whitespace-pre-line"><LinkedText text={comment.text} /></span>
        </p>
        {comment.photo && <CommentPhoto photo={comment.photo} by={author.username} />}
        <div className="mt-1 flex flex-wrap items-center gap-x-4 text-xs text-muted">
          {!reel && time}
          {number > 0 && !(reel && canLike) && <span className="font-semibold">{t('likes.number', { number })}</span>}
          {canReact && <button type="button" onClick={() => onReply(comment)} className={textButton}>{t('reply')}</button>}
          {(viewer.canDelete || !isMine) && !isAsking && (
            <CommentMenu onReport={isMine ? undefined : () => setIsReporting(true)} onDelete={viewer.canDelete ? () => setIsAsking(true) : undefined} />
          )}
        </div>
        {like.isError && <p role="alert" className="mt-1 text-xs text-muted">{t('actionFailed')}</p>}
        {isAsking && <DeleteComment postId={postId} comment={comment} onClose={() => setIsAsking(false)} />}
        {isReporting && <ReportDialog kind="COMMENT" id={comment.id} onClose={() => setIsReporting(false)} />}
      </div>
      {canLike && (
        <HeartButton liked={viewer.liked} name={viewer.liked ? t('likes.remove', { number }) : t('likes.add', { number })}
          onPress={like.press} heartSize={reel ? 'size-5' : 'size-3.5'} className={reel ? 'min-w-9 flex-col self-start pt-2 text-xs text-muted' : '-mr-2 self-start p-2'}>
          {reel && number > 0 && number}
        </HeartButton>
      )}
    </article>
  );
}

function DeleteComment({ postId, comment, onClose }: { postId: string; comment: CommentView; onClose: () => void }) {
  const { t } = useTranslation('comments');
  const { mutate, isPending, isError } = useDeleteComment(postId, comment);
  return (
    <div className="py-2">
      <DeleteQuestion question={comment.counts.replies > 0 ? t('deleting.questionWithReplies') : t('deleting.question')}
        yes={t('deleting.yes')} cancel={t('cancel')} error={isError && t('actionFailed')}
        isPending={isPending} onYes={() => mutate()} onCancel={onClose} />
    </div>
  );
}
