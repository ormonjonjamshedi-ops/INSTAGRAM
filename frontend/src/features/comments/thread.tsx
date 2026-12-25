// One comment with its replies and the form of a reply. There is only one level of replies.
import { useContext, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { textButton } from '../../shared/ui/button-style';
import { useCommentList, withoutRepeats, type CommentView } from './api';
import { CommentForm } from './comment-form';
import { CommentItem } from './comment-item';
import { ListFrame } from './list-frame';
import { ReelLookContext } from './reel-look';

type ThreadProps = { postId: string; comment: CommentView; canReact: boolean };

export function Thread({ postId, comment, canReact }: ThreadProps) {
  const { t } = useTranslation('comments');
  const [isOpen, setIsOpen] = useState(false);
  const [answered, setAnswered] = useState<CommentView | null>(null); // the comment or the reply that I answer
  const reel = useContext(ReelLookContext);
  const { replies } = comment.counts;

  /** Opens the replies too, so that the new one appears in its place. */
  function answer(target: CommentView) {
    setIsOpen(true);
    if (reel) reel.onAnswer(target, comment.id);
    else setAnswered(target);
  }
  const itemProps = { postId, canReact, onReply: answer };

  return (
    <li>
      <CommentItem comment={comment} {...itemProps} />
      <div className={reel ? 'ml-14' : 'ml-11'}>
        {replies > 0 && (
          <button type="button" aria-expanded={isOpen} onClick={() => setIsOpen(!isOpen)}
            className={`mt-2 flex items-center gap-3 py-1 ${textButton}`}>
            <span aria-hidden className="h-px w-6 bg-muted" />
            {isOpen ? t('replies.hide') : t('replies.show', { number: replies })}
          </button>
        )}
        {isOpen && replies > 0 && <Replies mainId={comment.id} {...itemProps} />}
        {answered && canReact && (
          <CommentForm key={answered.id} postId={postId} mainId={comment.id} label={t('form.replyTo', { name: answered.author.username })}
            onClose={() => setAnswered(null)} />
        )}
      </div>
    </li>
  );
}

type RepliesProps = { postId: string; mainId: string; canReact: boolean; onReply: (target: CommentView) => void };

function Replies({ mainId, ...itemProps }: RepliesProps) {
  const list = useCommentList(itemProps.postId, mainId);
  const replies = withoutRepeats(list.data?.pages.flatMap((part) => part.items) ?? [])
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt)); // my new reply waits at the end until its part is loaded
  return (
    <ListFrame list={list}>
      <ul className="flex flex-col gap-4 py-2">
        {replies.map((reply) => <li key={reply.id}><CommentItem comment={reply} {...itemProps} /></li>)}
      </ul>
    </ListFrame>
  );
}
