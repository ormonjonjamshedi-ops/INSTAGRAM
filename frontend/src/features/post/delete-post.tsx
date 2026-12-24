// Only for the owner: delete the post after a question.
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { mainButton, quietButton } from '../../shared/ui/button-style';
import { profilePath } from '../profile/use-profile';
import { useDeletePost, type PostView } from './api';

export function DeletePost({ post }: { post: PostView }) {
  const { t } = useTranslation('post');
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  // replace: the Back button must not lead to a post that does not exist.
  const { mutate, isPending, isError, reset } = useDeletePost(post.id, () => router.replace(profilePath(post.author.username)));

  function close() {
    reset(); // forget the old error
    setIsOpen(false);
  }

  return (
    <section className="mt-6 border-t border-border pt-4 text-sm">
      {!isOpen && (
        <button type="button" onClick={() => setIsOpen(true)} className="cursor-pointer font-semibold hover:opacity-70">{t('deleting.open')}</button>
      )}
      {isOpen && (
        <>
          <p className="mb-4">{t('deleting.question')}</p>
          {isError && <p role="alert" className="mb-4 font-semibold">{t('deleting.failed')}</p>}
          <div className="flex flex-wrap gap-3">
            <button type="button" disabled={isPending} onClick={() => mutate()} className={mainButton}>{t('deleting.yes')}</button>
            <button type="button" disabled={isPending} onClick={close} className={quietButton}>{t('deleting.cancel')}</button>
          </div>
        </>
      )}
    </section>
  );
}
