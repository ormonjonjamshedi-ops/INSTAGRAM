// Saves a post or takes it out of the saved ones. It can stand under any post.
import { Bookmark } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useSave } from './api';

export function SaveButton({ postId, isSaved }: { postId: string; isSaved: boolean }) {
  const { t } = useTranslation('saves');
  const { press, isError } = useSave(postId, isSaved);
  return (
    <div className="flex flex-wrap items-center gap-3 py-2 text-sm">
      <button type="button" onClick={press} className="flex cursor-pointer items-center gap-2 py-1 font-semibold hover:opacity-70">
        <Bookmark aria-hidden className={`size-5 ${isSaved ? 'fill-current' : ''}`} />
        {t(isSaved ? 'remove' : 'save')}
      </button>
      {isError && <span role="alert" className="text-muted">{t('failed')}</span>}
    </div>
  );
}
