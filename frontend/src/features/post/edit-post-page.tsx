'use client';

// /p/<id>/edit: only for the owner of the post.
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useTranslation } from 'react-i18next';
import { NotFoundPage } from '../../shell/not-found-page';
import type { UploadItem } from '../media/use-upload-list';
import { isStatus, postPath, usePostToEdit, useSavePost, type PostView } from './api';
import { PostForm } from './post-form';
import { reasonOf } from './send-error';
import { WithPost } from './with-post';

export function EditPostPage() {
  const { id } = useParams<{ id: string }>();
  return (
    <WithPost query={usePostToEdit(id)}>
      {(post) => (post.viewer.isOwner && !post.product ? <EditPost key={post.id} post={post} /> : <NotFoundPage />)}
    </WithPost>
  );
}

function EditPost({ post }: { post: PostView }) {
  const { t } = useTranslation('post');
  const router = useRouter();
  // replace: the Back button must not open the form again.
  const { mutate, isPending, isSuccess, error } = useSavePost(post.id, () => router.replace(postPath(post.id)));

  // The files of the post look like uploaded ones, so one list shows both.
  const saved = post.media.map((file, i): UploadItem => ({
    key: file.id,
    name: t(file.kind === 'IMAGE' ? 'form.photo' : 'form.video', { number: i + 1 }),
    kind: file.kind === 'IMAGE' ? 'photo' : 'video',
    previewUrl: file.url,
    state: 'ready',
    progress: 1,
    media: file,
  }));

  let button = t('editing.button');
  if (error) button = t('retry');
  if (isPending || isSuccess) button = t('editing.sending');

  function errorText() {
    const reason = reasonOf(error);
    if (isStatus(error, 404)) return t('editing.gone');
    if (reason === 'badFiles') return t('editing.badFiles');
    return reason && t(`form.${reason}`);
  }

  return (
    <PostForm title={t('editing.title')} caption={post.caption} saved={saved} button={button}
      isSending={isPending || isSuccess} error={errorText()} onSend={mutate}>
      <Link href={postPath(post.id)} className="py-1 text-center text-sm font-semibold hover:opacity-70">{t('editing.cancel')}</Link>
    </PostForm>
  );
}
