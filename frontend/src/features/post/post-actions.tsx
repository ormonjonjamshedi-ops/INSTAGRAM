// Ряд кнопок под постом: like, комментарии, репост, поделиться, сохранить.
import { MessageCircle } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CommentsWindow } from '../comments/comments-window';
import type { Like } from '../likes/api';
import { LikeButton } from '../likes/like-button';
import { RepostButton } from '../reposts/repost-button';
import { SaveButton } from '../saves/save-button';
import { postPath, type PostView } from './api';
import { ShareButton } from './share-button';

const commentStyle = 'flex cursor-pointer items-center gap-2 py-3 text-sm font-semibold hover:opacity-70';

/** `hasComments`: комментарии стоят на этой же странице. Иначе кнопка открывает их в окне. */
export function PostActions({ post, like, hasComments }: { post: PostView; like: Like; hasComments: boolean }) {
  const { t } = useTranslation('likes');
  const [isOpen, setIsOpen] = useState(false); // окно с комментариями
  const name = t('comments', { number: post.counts.comments });
  const content = <><MessageCircle aria-hidden className="size-6" />{post.counts.comments}</>;
  return (
    <div className="flex flex-wrap items-center gap-x-5">
      <LikeButton post={post} like={like} />
      {hasComments
        ? <Link href={`${postPath(post.id)}#comments`} aria-label={name} title={name} className={commentStyle}>{content}</Link>
        : <button type="button" aria-haspopup="dialog" onClick={() => setIsOpen(true)} aria-label={name} title={name} className={commentStyle}>{content}</button>}
      {!post.product && <RepostButton post={post} />}
      <ShareButton postId={post.id} />
      <div className="ml-auto"><SaveButton postId={post.id} isSaved={post.viewer.saved} /></div>
      {isOpen && <CommentsWindow post={post} onClose={() => setIsOpen(false)} />}
    </div>
  );
}
