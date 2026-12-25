// Who has liked a reel, with the follow button beside every person.
import { useTranslation } from 'react-i18next';
import { useMe } from '../auth/use-me';
import { usePeople } from '../follow/api';
import { FollowButton } from '../follow/follow-button';
import { PeopleList } from '../follow/people-list';
import { SmallWindow } from './reel-window';

export function LikersWindow({ postId, onClose }: { postId: string; onClose: () => void }) {
  const { t } = useTranslation('reels');
  const me = useMe();
  const list = usePeople(`/posts/${postId}/likes`);
  return (
    <SmallWindow title={t('likers.title')} onClose={onClose} height="h-[70dvh]">
      <PeopleList list={list} empty={<p className="py-8 text-center text-muted">{t('likers.empty')}</p>}
        action={(person) => person.id !== me?.id && <FollowButton person={person} />} />
    </SmallWindow>
  );
}
