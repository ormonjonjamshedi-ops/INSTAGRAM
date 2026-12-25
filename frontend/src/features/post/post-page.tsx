'use client';

// /p/<id>: one post.
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useTranslation } from 'react-i18next';
import { postPath, usePost, type PostView } from './api';
import { DeletePost } from './delete-post';
import { PostCard } from './post-card';
import { WithPost } from './with-post';

export function PostPage() {
  const { id } = useParams<{ id: string }>();
  return <WithPost query={usePost(id)}>{(post) => <OnePost key={post.id} post={post} />}</WithPost>;
}

function OnePost({ post }: { post: PostView }) {
  const { t } = useTranslation('post');
  const footer = (
    <>
      {post.viewer.isOwner && (
        <section className="mt-6 flex flex-col items-start gap-4 border-t border-border pt-4 text-sm">
          <Link href={`${postPath(post.id)}/edit`} className="font-semibold hover:opacity-70">{t('editing.open')}</Link>
          <DeletePost post={post} />
        </section>
      )}
      <div id="comments" />
    </>
  );
  return (
    <>
      <h1 className="sr-only">{t('title')}</h1>
      <PostCard post={post} footer={footer} />
    </>
  );
}
