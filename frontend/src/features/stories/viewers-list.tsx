// Who has seen my story and who likes it. It lies over the story.
import { X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { PeopleList } from '../follow/people-list';
import { LikedMark } from '../likes/heart-button';
import { useViewers } from './api';

type ViewersListProps = { storyId: string; onClose: () => void; onLeave: () => void };

export function ViewersList({ storyId, onClose, onLeave }: ViewersListProps) {
  const { t } = useTranslation('stories');
  const list = useViewers(storyId);
  return (
    <section aria-label={t('viewers.title')} className="absolute inset-0 overflow-y-auto bg-bg px-3"
      // A press on a person opens the profile, so the stories close.
      onClick={(event) => { if ((event.target as Element).closest('a')) onLeave(); }}>
      <header className="sticky top-0 flex items-center justify-between bg-bg py-3">
        <h2 className="font-semibold">{t('viewers.title')}</h2>
        <button type="button" aria-label={t('viewers.close')} onClick={onClose} className="cursor-pointer rounded-full p-1.5 hover:opacity-70">
          <X aria-hidden className="size-5" />
        </button>
      </header>
      <PeopleList list={list} empty={<p className="py-8 text-center text-muted">{t('viewers.empty')}</p>} action={(person) => person.hasLiked && <LikedMark name={t('viewers.liked')} />} />
    </section>
  );
}
