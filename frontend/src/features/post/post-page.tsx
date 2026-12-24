'use client';

// /p/<id>: one post.
import { CircleAlert, LoaderCircle } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useTranslation } from 'react-i18next';
import { Avatar } from '../../shared/ui/avatar';
import { mainButton } from '../../shared/ui/button-style';
import { EmptyState } from '../../shared/ui/empty-state';
import { NotFoundPage } from '../../shell/not-found-page';
import { profilePath } from '../profile/use-profile';
import { SaveButton } from '../saves/save-button';
import { isStatus, postDate, usePost, type PostView } from './api';
import { Carousel } from './carousel';
import { DeletePost } from './delete-post';
import { ShareButton } from './share-button';

export function PostPage() {
  const { t } = useTranslation('post');
  const { id } = useParams<{ id: string }>();
  const { data: post, error, isFetching, refetch } = usePost(id);

  if (isStatus(error, 404)) return <NotFoundPage />; // hidden, deleted or never existed: the same page
  if (post) return <PostCard key={post.id} post={post} />;
  if (isFetching) {
    return (
      <p role="status" className="flex items-center justify-center gap-3 py-20 text-muted">
        <LoaderCircle aria-hidden className="size-6 animate-spin" />
        {t('loading')}
      </p>
    );
  }
  return (
    <EmptyState icon={CircleAlert} title={t('failed')}>
      <button type="button" className={mainButton} onClick={() => void refetch()}>{t('retry')}</button>
    </EmptyState>
  );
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
      {post.viewer.isOwner && <DeletePost post={post} />}
    </article>
  );
}
