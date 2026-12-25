// Пост целиком: автор, файлы, кнопки и текст. Одинаковый в ленте и на своей странице.
import Link from 'next/link';
import type { ReactNode } from 'react';
import { Avatar } from '../../shared/ui/avatar';
import { profilePath } from '../profile/use-profile';
import { postDate, type PostView } from './api';
import { Carousel } from './carousel';
import { PostActions } from './post-actions';

/** `children` стоят над автором, `footer` под текстом. */
export function PostCard({ post, children, footer }: { post: PostView; children?: ReactNode; footer?: ReactNode }) {
  const { author } = post;
  return (
    <article className="mx-auto w-full max-w-[470px]">
      {children}
      <header className="flex items-center gap-3 pb-3">
        <Link href={profilePath(author.username)} className="flex min-w-0 items-center gap-3 text-sm font-semibold hover:opacity-70">
          <Avatar url={author.avatarUrl} className="size-9" />
          <span className="truncate">{author.username}</span>
        </Link>
        <time dateTime={post.createdAt} className="ml-auto shrink-0 text-xs text-muted">{postDate(post.createdAt)}</time>
      </header>
      <Carousel files={post.media} />
      <PostActions post={post} />
      {post.caption && <p className="text-sm wrap-anywhere whitespace-pre-line">{post.caption}</p>}
      {footer}
    </article>
  );
}
