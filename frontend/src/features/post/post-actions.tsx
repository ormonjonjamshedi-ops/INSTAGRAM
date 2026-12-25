// Ряд кнопок под постом: like, комментарии, репост, поделиться, сохранить.
import { MessageCircle } from 'lucide-react';
import Link from 'next/link';
import { useTranslation } from 'react-i18next';
import { LikeButton } from '../likes/like-button';
import { RepostButton } from '../reposts/repost-button';
import { SaveButton } from '../saves/save-button';
import { postPath, type PostView } from './api';
import { ShareButton } from './share-button';

export function PostActions({ post }: { post: PostView }) {
  const { t } = useTranslation('likes');
  const name = t('comments', { number: post.counts.comments });
  return (
    <div className="flex flex-wrap items-center gap-x-5">
      <LikeButton post={post} />
      <Link href={`${postPath(post.id)}#comments`} aria-label={name} title={name} className="flex items-center gap-2 py-3 text-sm font-semibold hover:opacity-70">
        <MessageCircle aria-hidden className="size-6" />
        {post.counts.comments}
      </Link>
      <RepostButton post={post} />
      <ShareButton postId={post.id} />
      <div className="ml-auto"><SaveButton postId={post.id} isSaved={post.viewer.saved} /></div>
    </div>
  );
}
