'use client';

// /u/<username>/followers и /u/<username>/following
import { ArrowLeft, Users } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useTranslation } from 'react-i18next';
import { ApiError } from '../../shared/api/client';
import { quietButton } from '../../shared/ui/button-style';
import { EmptyState } from '../../shared/ui/empty-state';
import { NotFoundPage } from '../../shell/not-found-page';
import { useMe } from '../auth/use-me';
import { profilePath } from '../profile/use-profile';
import { usePeople, useRemoveFollower, type Person } from './api';
import { ActionError, FollowButton } from './follow-button';
import { PeopleList } from './people-list';
import { PrivateAccount } from './private-account';

export function FollowListPage({ side }: { side: 'followers' | 'following' }) {
  const { t } = useTranslation('follow');
  const username = useParams<{ username: string }>().username.toLowerCase();
  const me = useMe();
  const list = usePeople(`/users/${encodeURIComponent(username)}/${side}`);
  if (!me) return null;

  const status = list.error instanceof ApiError ? list.error.status : 0;
  if (status === 404) return <NotFoundPage />;
  const isMyFollowers = side === 'followers' && me.username === username;

  return (
    <>
      <div className="mb-4 flex items-center gap-3">
        <Link href={profilePath(username)} aria-label={username} title={username} className="rounded-full p-1.5 hover:bg-surface">
          <ArrowLeft aria-hidden className="size-6" />
        </Link>
        <h1 className="text-2xl font-bold">{t(`${side}.title`)}</h1>
      </div>
      {status === 403 ? <PrivateAccount /> : (
        <PeopleList list={list} empty={<EmptyState icon={Users} heading="h2" title={t(`${side}.empty`)} />}
          action={(person) => {
            if (person.id === me.id) return null; // рядом со мной кнопки нет
            return isMyFollowers ? <RemoveButton person={person} /> : <FollowButton person={person} />;
          }} />
      )}
    </>
  );
}

function RemoveButton({ person }: { person: Person }) {
  const { t } = useTranslation('follow');
  const { mutate, isPending, isError } = useRemoveFollower(person.id);
  return (
    <div className="shrink-0">
      <button type="button" disabled={isPending} aria-label={`${t('remove')}: ${person.username}`} onClick={() => mutate()} className={quietButton}>
        {t('remove')}
      </button>
      {isError && <ActionError />}
    </div>
  );
}
