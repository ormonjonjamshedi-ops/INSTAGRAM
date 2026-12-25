// The comments under a post: the number, the form and the list.
import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import type { PostView } from '../post/api';
import { useCommentList, withoutRepeats } from './api';
import { CommentForm } from './comment-form';
import { ListFrame } from './list-frame';
import { Thread } from './thread';

export function Comments({ post }: { post: PostView }) {
  const { t } = useTranslation('comments');
  const titleId = useId();
  const list = useCommentList(post.id, null);
  const parts = list.data?.pages ?? [];
  const comments = withoutRepeats(parts.flatMap((part) => part.items));
  const canReact = parts.at(-1)?.canReact ?? false; // the server knows who may write here

  return (
    <section aria-labelledby={titleId} className="mt-6 border-t border-border pt-4">
      <h2 id={titleId} className="mb-3 font-semibold">{t('title', { number: post.counts.comments })}</h2>
      {canReact && <CommentForm postId={post.id} mainId={null} label={t('form.label')} />}
      <ListFrame list={list}>
        {comments.length === 0 && <p className="py-6 text-center text-sm text-muted">{t('empty')}</p>}
        <ul className="flex flex-col gap-5 pt-4">
          {comments.map((comment) => <Thread key={comment.id} postId={post.id} comment={comment} canReact={canReact} />)}
        </ul>
      </ListFrame>
    </section>
  );
}
