'use client';

// /create: a new post. /create/reel: a new reel, that is a post with one video.
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { postPath, useCreatePost } from '../post/api';
import { PostForm } from '../post/post-form';
import { reasonOf } from '../post/send-error';

export function CreatePage({ isReel = false }: { isReel?: boolean }) {
  const [number, setNumber] = useState(0);
  // A new key is a new empty form: the files stop and the text is gone.
  return <NewPost key={number} isReel={isReel} onDiscard={() => setNumber(number + 1)} />;
}

export const CreateReelPage = () => <CreatePage isReel />;

function NewPost({ isReel, onDiscard }: { isReel: boolean; onDiscard: () => void }) {
  const { t } = useTranslation('post');
  const router = useRouter();
  const { mutate, isPending, isSuccess, error } = useCreatePost((post) => router.push(postPath(post.id)));
  const reason = reasonOf(error);

  let button = t('creating.button');
  if (reason) button = t('retry');
  if (isPending || isSuccess) button = t('creating.sending');

  return (
    <PostForm title={isReel ? t('creating.reelTitle') : t('pages:create.title')} isReel={isReel} onDiscard={onDiscard}
      button={button} isSending={isPending || isSuccess} onSend={mutate}
      error={reason === 'badFiles' ? <PerhapsPublished /> : reason && t(`form.${reason}`)} />
  );
}

/**
 * The server does not take these files. The usual reason: the last try made the post,
 * but its answer was lost on the way. We cannot be sure, so the person looks at the profile.
 */
function PerhapsPublished() {
  const { t } = useTranslation('post');
  return (
    <>
      {t('creating.badFiles')}{' '}
      <Link href="/profile" className="font-semibold text-accent hover:opacity-70">{t('creating.toProfile')}</Link>
    </>
  );
}
