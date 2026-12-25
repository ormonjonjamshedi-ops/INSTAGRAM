// The window of a group: its photo and name, the people, adding, removing and leaving.
import { UserPlus } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { mainButton, quietButton } from '../../shared/ui/button-style';
import { Dialog } from '../../shared/ui/dialog';
import { useMe } from '../auth/use-me';
import type { Card } from '../follow/api';
import { PeopleList } from '../follow/people-list';
import { DeleteQuestion } from '../post/delete-question';
import type { Group } from './api';
import { GroupAvatar } from './group-avatar';
import { groupError, MAX_NAME, MAX_OTHERS, useAddMembers, useEditGroup, useMembers, useRemoveMember, type Member } from './groups-api';
import { PickPeople } from './pick-people';

type GroupWindowProps = { id: string; group: Group; onClose: () => void };

export function GroupWindow({ id, group, onClose }: GroupWindowProps) {
  const { t } = useTranslation('messages');
  const [isAdding, setIsAdding] = useState(false);
  const { data: members, error, isFetching, refetch } = useMembers(id);
  return (
    <Dialog title={isAdding ? t('group.add') : t('group.title')} close={t('close')} onClose={onClose}>
      {isAdding && members
        ? <AddPeople id={id} members={members} onEnd={() => setIsAdding(false)} />
        : (
          <div className="overflow-y-auto px-4 py-4">
            <Look id={id} group={group} />
            <button type="button" disabled={!members} onClick={() => setIsAdding(true)} className={`mb-2 flex w-full items-center justify-center gap-2 ${quietButton}`}>
              <UserPlus aria-hidden className="size-5" />
              {t('group.add')}
            </button>
            <People id={id} isAdmin={group.isAdmin} onClose={onClose}
              list={{ items: members, error: members || isFetching ? null : error, retry: () => void refetch(), hasMore: false, isLoadingMore: false, loadMore: () => {} }} />
          </div>
        )}
    </Dialog>
  );
}

/** The photo and the name. Every member may change them. */
function Look({ id, group }: { id: string; group: Group }) {
  const { t } = useTranslation(['messages', 'profile']);
  const [name, setName] = useState(group.name);
  const { mutate, isPending, error } = useEditGroup(id);
  const typed = name.trim();
  return (
    <div className="flex flex-col items-center gap-3 pb-4">
      <GroupAvatar url={group.photoUrl} className="size-24" />
      <div className="flex flex-wrap justify-center gap-x-6 gap-y-2 text-sm font-semibold">
        <label className="cursor-pointer rounded text-accent hover:opacity-70 has-focus-visible:outline-2 has-disabled:cursor-default has-disabled:opacity-50">
          {t('profile:photo.choose')}
          <input type="file" accept="image/jpeg,image/png,image/webp" disabled={isPending} className="sr-only"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) mutate({ photo: file });
              event.target.value = ''; // the same file can be chosen again
            }} />
        </label>
        {group.photoUrl && (
          <button type="button" disabled={isPending} onClick={() => mutate({ photo: null })} className="cursor-pointer hover:opacity-70 disabled:cursor-default disabled:opacity-50">
            {t('profile:photo.remove')}
          </button>
        )}
      </div>
      <form className="flex w-full gap-2" onSubmit={(event) => {
        event.preventDefault();
        mutate({ name: typed });
      }}>
        <input value={name} onChange={(event) => setName(event.target.value)} maxLength={MAX_NAME} autoComplete="off" aria-label={t('group.name')}
          className="min-w-0 flex-1 rounded-lg border border-border bg-bg px-3 py-2 text-base" />
        <button type="submit" disabled={isPending || typed === '' || typed === group.name} className={mainButton}>{t('group.save')}</button>
      </form>
      {error && <p role="alert" className="text-center text-sm">{t(`group.errors.${groupError(error)}`)}</p>}
    </div>
  );
}

type PeopleProps = { id: string; isAdmin: boolean; list: Parameters<typeof PeopleList<Member>>[0]['list']; onClose: () => void };

function People({ id, isAdmin, list, onClose }: PeopleProps) {
  const { t } = useTranslation('messages');
  const me = useMe();
  const router = useRouter();
  const [leaving, setLeaving] = useState<Card | null>(null); // whom we ask about: another person or me
  const isMe = leaving?.id === me?.id;
  const { mutate, isPending, error, reset } = useRemoveMember(id, () => {
    setLeaving(null);
    if (!isMe) return;
    onClose();
    router.replace('/messages');
  });
  const ask = (person: Card) => {
    reset(); // forget the error of the last person
    setLeaving(person);
  };

  if (leaving) {
    return (
      <DeleteQuestion question={isMe ? t('group.leaveQuestion') : t('group.removeQuestion', { name: leaving.username })}
        yes={isMe ? t('group.leaveYes') : t('group.removeYes')} cancel={t('cancel')} error={error && t(`group.errors.${groupError(error)}`)}
        isPending={isPending} onYes={() => mutate(leaving.id)} onCancel={() => setLeaving(null)} />
    );
  }
  return (
    <>
      <PeopleList list={list} empty={null} action={(person) => (
        <span className="flex shrink-0 items-center gap-2 text-sm">
          {person.isAdmin && <span className="text-xs text-muted">{t('group.admin')}</span>}
          {isAdmin && person.id !== me?.id && (
            <button type="button" aria-label={t('group.removePerson', { name: person.username })} onClick={() => ask(person)} className="cursor-pointer font-semibold hover:opacity-70">
              {t('group.remove')}
            </button>
          )}
        </span>
      )} />
      {me && <button type="button" onClick={() => ask({ ...me, avatarUrl: me.avatarUrl ?? null })} className={`mt-3 w-full ${quietButton}`}>{t('group.leave')}</button>}
    </>
  );
}

function AddPeople({ id, members, onEnd }: { id: string; members: Member[]; onEnd: () => void }) {
  const { t } = useTranslation('messages');
  const [people, setPeople] = useState<Card[]>([]);
  const { mutate, isPending, error } = useAddMembers(id, onEnd);
  return (
    <>
      <PickPeople chosen={people} onChange={setPeople} max={MAX_OTHERS + 1 - members.length} members={members.map((member) => member.id)} />
      <footer className="border-t border-border p-3 text-center text-sm">
        {error && <p role="alert" className="pb-2">{t(`group.errors.${groupError(error)}`)}</p>}
        <div className="flex gap-2">
          <button type="button" onClick={onEnd} className={quietButton}>{t('back')}</button>
          <button type="button" disabled={people.length === 0 || isPending} onClick={() => mutate(people)} className={`flex-1 ${mainButton}`}>
            {t('group.addNumber', { number: people.length })}
          </button>
        </div>
      </footer>
    </>
  );
}
