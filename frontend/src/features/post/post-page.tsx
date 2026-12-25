'use client';

// /p/:id: the page of one post.
import { useParams } from 'next/navigation';
import { useTranslation } from 'react-i18next';
import { Comments } from '../comments/comments';
import { usePost, type PostView } from './api';
import { OwnerActions } from './owner-actions';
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
      {post.viewer.isOwner && <div className="pt-4"><OwnerActions post={post} /></div>}
      <div id="comments"><Comments post={post} /></div>
    </>
  );
  return (
    <>
      <h1 className="sr-only">{t('title')}</h1>
      <PostCard post={post} footer={footer} />
    </>
  );
}
