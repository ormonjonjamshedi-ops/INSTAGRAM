'use client';

// /create/ad: choose my own post, then start its ad.
import { ArrowLeft, Grid3x3 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useMe } from '../auth/use-me';
import { usePost, useUserPosts, type PostView } from '../post/api';
import { Carousel } from '../post/carousel';
import { PostList } from '../post/post-grid';
import { useProfile } from '../profile/use-profile';
import { AdButton } from './ad-button';

export function NewAdPage() {
  const { t } = useTranslation('ads');
  const me = useMe();
  const [post, setPost] = useState<PostView | null>(null);
  return (
    <div className="flex flex-col gap-4">
      <header className="flex items-center gap-2">
        {post && (
          <button type="button" aria-label={t('post:form.back')} onClick={() => setPost(null)} className="cursor-pointer rounded-full p-1.5 hover:bg-surface">
            <ArrowLeft aria-hidden className="size-6" />
          </button>
        )}
        <h1 className="text-xl font-bold">{t('start')}</h1>
      </header>
      {post && <ChosenPost post={post} />}
      {!post && me && <MyPosts username={me.username} onChoose={setPost} />}
    </div>
  );
}

function MyPosts({ username, onChoose }: { username: string; onChoose: (post: PostView) => void }) {
  const { t } = useTranslation('ads');
  const list = useUserPosts(username);
  const isPrivate = useProfile(username).data?.isPrivate;
  if (isPrivate) return <p role="status" className="py-20 text-center text-muted">{t('errors.isPrivate')}</p>;
  return (
    <>
      <p className="text-sm text-muted">{t('choose')}</p>
      {/* A thing from the shop cannot be an ad (021-AC2). */}
      <PostList list={list} icon={Grid3x3} empty={t('profile:empty.posts')} isShown={(post) => !post.product} onChoose={onChoose} />
    </>
  );
}

function ChosenPost({ post }: { post: PostView }) {
  const { data = post } = usePost(post.id); // after the start it knows the last day
  return (
    <>
      <div className="mx-auto w-full max-w-[420px]"><Carousel files={data.media} /></div>
      {data.caption && <p className="line-clamp-3 text-sm wrap-anywhere whitespace-pre-line">{data.caption}</p>}
      <AdButton post={data} />
    </>
  );
}
