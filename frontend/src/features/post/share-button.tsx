// "Share" under a post: opens the choice between the link and sending to people.
import { Send } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ShareDialog } from '../messages/share-dialog';

export function ShareButton({ postId }: { postId: string }) {
  const { t } = useTranslation('post');
  const [isOpen, setIsOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setIsOpen(true)} title={t('share.button')} className="flex cursor-pointer items-center py-3 hover:opacity-70">
        <Send aria-hidden className="size-6" />
        <span className="sr-only">{t('share.button')}</span>
      </button>
      {isOpen && <ShareDialog postId={postId} onClose={() => setIsOpen(false)} />}
    </>
  );
}
