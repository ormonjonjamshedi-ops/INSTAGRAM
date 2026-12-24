'use client';

// /p/<id>: one post.
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useTranslation } from 'react-i18next';
import { Avatar } from '../../shared/ui/avatar';
import { Comments } from '../comments/comments';
import { profilePath } from '../profile/use-profile';
import { SaveButton } from '../saves/save-button';
import { postDate, postPath, usePost, type PostView } from './api';
import { Carousel } from './carousel';
import { DeletePost } from './delete-post';
import { ShareButton } from './share-button';
import { WithPost } from './with-post';

export function PostPage() {
  const { id } = useParams<{ id: string }>();
  return <WithPost query={usePost(id)}>{(post) => <PostCard key={post.id} post={post} />}</WithPost>;
}

function PostCard({ post }: { post: PostView }) {
  const { t } = useTranslation('post');
  const { author } = post;
  return (
    <article className="mx-auto max-w-[470px]">
      <h1 className="sr-only">{t('title')}</h1>
      <header className="flex items-center gap-3 pb-3">
        <Link href={profilePath(author.username)} className="flex min-w-0 items-center gap-3 text-sm font-semibold hover:opacity-70">
          <Avatar url={author.avatarUrl} className="size-9" />
          <span className="truncate">{author.username}</span>
        </Link>
        <time dateTime={post.createdAt} className="ml-auto shrink-0 text-xs text-muted">{postDate(post.createdAt)}</time>
      </header>
      <Carousel files={post.media} />
      <div className="flex flex-wrap items-center justify-between gap-x-4">
        <ShareButton postId={post.id} />
        <SaveButton postId={post.id} isSaved={post.viewer.saved} />
      </div>
      {post.caption && <p className="text-sm wrap-anywhere whitespace-pre-line">{post.caption}</p>}
      {post.viewer.isOwner && (
        <section className="mt-6 flex flex-col items-start gap-4 border-t border-border pt-4 text-sm">
          <Link href={`${postPath(post.id)}/edit`} className="font-semibold hover:opacity-70">{t('editing.open')}</Link>
          <DeletePost post={post} />
        </section>
      )}
      <Comments post={post} />
    </article>
  );
}
