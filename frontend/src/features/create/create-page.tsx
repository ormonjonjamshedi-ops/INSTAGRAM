'use client';

// /create: a new post.
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslation } from 'react-i18next';
import { StartLiveLink } from '../lives/start-link';
import { postPath, useCreatePost } from '../post/api';
import { PostForm } from '../post/post-form';
import { reasonOf } from '../post/send-error';

export function CreatePage() {
  const { t } = useTranslation('post');
  const router = useRouter();
  const { mutate, isPending, isSuccess, error } = useCreatePost((post) => router.push(postPath(post.id)));
  const reason = reasonOf(error);

  let button = t('creating.button');
  if (reason) button = t('retry');
  if (isPending || isSuccess) button = t('creating.sending');

  return (
    <>
      <StartLiveLink />
      <PostForm title={t('pages:create.title')} button={button} isSending={isPending || isSuccess} onSend={mutate}
        error={reason === 'badFiles' ? <PerhapsPublished /> : reason && t(`form.${reason}`)} />
    </>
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
