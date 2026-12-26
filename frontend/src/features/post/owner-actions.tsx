// Only for the owner of the post: the ad, "Edit" and "Delete". Deleting asks first.
import { Pencil, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AdButton } from '../ads/ad-button';
import { profilePath } from '../profile/use-profile';
import { SoldButton } from '../shop/product-info';
import { postPath, useDeletePost, type PostView } from './api';
import { DeleteQuestion } from './delete-question';

const button = 'flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-lg bg-surface px-4 py-2.5 text-sm font-semibold transition-opacity hover:opacity-70';

export function OwnerActions({ post }: { post: PostView }) {
  const { t } = useTranslation('post');
  const router = useRouter();
  const [isAsking, setIsAsking] = useState(false); // "delete it?"
  // replace: the Back button must not lead to a post that does not exist.
  const { mutate, isPending, isError, reset } = useDeletePost(post.id, () => router.replace(profilePath(post.author.username)));

  function cancel() {
    reset(); // forget the old error
    setIsAsking(false);
  }

  if (isAsking) {
    return (
      <DeleteQuestion question={t(post.product ? 'shop:deleteQuestion' : 'deleting.question')} yes={t('deleting.yes')} cancel={t('deleting.cancel')}
        error={isError && t('deleting.failed')} isPending={isPending} onYes={() => mutate()} onCancel={cancel} />
    );
  }
  return (
    <>
      {post.product ? <SoldButton id={post.id} isSold={post.product.isSold} /> : <AdButton post={post} />}
      <div className="flex gap-2">
        <Link href={post.product ? `/shop/${post.id}/edit` : `${postPath(post.id)}/edit`} className={button}>
          <Pencil aria-hidden className="size-4" />
          {t('editing.open')}
        </Link>
        <button type="button" onClick={() => setIsAsking(true)} className={button}>
          <Trash2 aria-hidden className="size-4" />
          {t('deleting.open')}
        </button>
      </div>
    </>
  );
}
