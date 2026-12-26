// Пост целиком: автор, файлы, кнопки и текст. Одинаковый в ленте и на своей странице.
import Link from 'next/link';
import type { ReactNode } from 'react';
import { Avatar } from '../../shared/ui/avatar';
import { useLike } from '../likes/api';
import { profilePath } from '../profile/use-profile';
import { postDate, postPath, type PostView } from './api';
import { Carousel } from './carousel';
import { LinkedText } from './linked-text';
import { ReportButton } from '../reports/report-button';
import { ProductInfo } from '../shop/product-info';
import { PostActions } from './post-actions';

type PostCardProps = {
  post: PostView;
  children?: ReactNode; // стоят над автором
  footer?: ReactNode; // стоит под текстом
  hasComments?: boolean; // комментарии уже есть под постом, окно не нужно
};

export function PostCard({ post, children, footer, hasComments = false }: PostCardProps) {
  const { author } = post;
  const like = useLike(post);
  return (
    <article className="mx-auto w-full max-w-[470px]">
      {children}
      <header className="flex items-center gap-3 pb-3">
        <Link href={profilePath(author.username)} className="flex min-w-0 items-center gap-3 text-sm font-semibold hover:opacity-70">
          <Avatar url={author.avatarUrl} className="size-9" />
          <span className="truncate">{author.username}</span>
        </Link>
        <Link href={postPath(post.id)} className="ml-auto shrink-0 text-xs text-muted hover:opacity-70">
          <time dateTime={post.createdAt}>{postDate(post.createdAt)}</time>
        </Link>
        {!post.viewer.isOwner && <ReportButton postId={post.id} />}
      </header>
      {/* Two presses never take the like away: only the heart button does. */}
      <Carousel files={post.media} onLike={() => { if (!post.viewer.liked) like.press(); }} />
      <PostActions post={post} like={like} hasComments={hasComments} />
      {post.product && <ProductInfo post={post} product={post.product} />}
      {post.caption && <p className="text-sm wrap-anywhere whitespace-pre-line"><LinkedText text={post.caption} hashtags={post.hashtags} /></p>}
      {footer}
    </article>
  );
}
