// The right column: who I am, and five people to follow.
// Screens under 1280 px hide it.
import { useTranslation } from 'react-i18next';
import Link from 'next/link';
import { useMe } from '../features/auth/use-me';
import { usePeople } from '../features/follow/api';
import { FollowButton } from '../features/follow/follow-button';
import { PeopleList } from '../features/follow/people-list';
import { profilePath } from '../features/profile/use-profile';
import { Avatar } from '../shared/ui/avatar';

export function Suggestions() {
  const { t } = useTranslation('shell');
  const me = useMe();
  const list = usePeople('/users/suggestions', 5);
  return (
    <aside className="hidden w-80 shrink-0 pt-1 text-sm xl:block">
      {me && (
        <Link href={profilePath(me.username)} className="mb-6 flex items-center gap-3">
          <Avatar url={me.avatarUrl} className="size-11" />
          <span className="min-w-0">
            <b className="block truncate font-semibold">{me.username}</b>
            <span className="block truncate text-muted">{me.fullName}</span>
          </span>
        </Link>
      )}
      <h2 className="mb-4 font-semibold">{t('suggestions.title')}</h2>
      <PeopleList list={list} hasMoreButton={false} empty={<p className="text-muted">{t('suggestions.empty')}</p>}
        action={(person) => <FollowButton person={person} />} />
    </aside>
  );
}
