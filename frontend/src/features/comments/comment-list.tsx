// The main comments of a post. The page of the post and the window over the feed both use it.
import { useTranslation } from 'react-i18next';
import { useCommentList, withoutRepeats } from './api';
import { ListFrame } from './list-frame';
import { Thread } from './thread';

/** The comments and "may I write here?": the server knows it. */
export function useMainComments(postId: string) {
  const list = useCommentList(postId, null);
  const parts = list.data?.pages ?? [];
  return {
    list,
    comments: withoutRepeats(parts.flatMap((part) => part.items)),
    canReact: parts.at(-1)?.canReact ?? false,
  };
}

type CommentListProps = { postId: string; main: ReturnType<typeof useMainComments> };

export function CommentList({ postId, main: { list, comments, canReact } }: CommentListProps) {
  const { t } = useTranslation('comments');
  return (
    <ListFrame list={list}>
      {comments.length === 0 && <p className="py-6 text-center text-xs text-muted">{t('empty')}</p>}
      <ul className="flex flex-col gap-5 pt-4">
        {comments.map((comment) => <Thread key={comment.id} postId={postId} comment={comment} canReact={canReact} />)}
      </ul>
    </ListFrame>
  );
}
