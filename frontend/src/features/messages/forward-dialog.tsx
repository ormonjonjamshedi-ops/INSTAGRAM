// The window "Forward": choose chats, groups or people for a copy of a message.
import { LoaderCircle } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Avatar } from '../../shared/ui/avatar';
import { mainButton, quietButton } from '../../shared/ui/button-style';
import { Dialog } from '../../shared/ui/dialog';
import { useConversations, withoutRepeats } from './api';
import { FindPeople } from './find-people';
import { GroupAvatar } from './group-avatar';
import { useForward, type Target } from './use-forward';

const MAX = 5; // every copy of a video takes its own place on the server

export function ForwardDialog({ messageId, onClose }: { messageId: string; onClose: () => void }) {
  const { t } = useTranslation('messages');
  const [text, setText] = useState('');
  const [chosen, setChosen] = useState<Target[]>([]);
  const { state, lost, sendTo } = useForward(messageId);

  function mark(target: Target) {
    const isChosen = chosen.some(({ key }) => key === target.key);
    const change = () => setChosen(isChosen ? chosen.filter(({ key }) => key !== target.key) : [...chosen, target]);
    return (
      <input type="checkbox" checked={isChosen} disabled={!isChosen && chosen.length >= MAX} onChange={change}
        aria-label={t('share.pick', { name: target.name })} className="size-5 shrink-0 cursor-pointer accent-accent disabled:cursor-not-allowed" />
    );
  }
  return (
    <Dialog title={t('forward.title')} close={t('close')} onClose={onClose}>
      {state === 'choosing' && (
        <>
          <FindPeople text={text} onText={setText} start={<Chats mark={mark} />} action={(person) => mark({ key: person.id, name: person.username })} />
          {chosen.length > 0 && (
            <footer className="border-t border-border p-3">
              <p className="truncate pb-2 text-xs text-muted">{chosen.map(({ name }) => name).join(', ')}</p>
              {chosen.length >= MAX && <p role="status" className="pb-2 text-center text-xs text-muted">{t('forward.tooMany', { max: MAX })}</p>}
              <button type="button" onClick={() => void sendTo(chosen)} className={`w-full ${mainButton}`}>{t('share.send', { number: chosen.length })}</button>
            </footer>
          )}
        </>
      )}
      {state === 'sending' && <p role="status" className="p-8 text-center text-sm text-muted">{t('sending')}</p>}
      {state === 'done' && lost.length === 0 && <p role="status" className="p-8 text-center text-sm">{t('forward.done')}</p>}
      {state === 'done' && lost.length > 0 && (
        <div role="alert" className="space-y-3 p-4 text-sm">
          <p className="font-semibold">{t('share.lost')}</p>
          <ul className="space-y-1 wrap-anywhere">
            {lost.map(({ target, reason }) => <li key={target.key}>{target.name}: {t(`failed.${reason ?? 'failed'}`)}</li>)}
          </ul>
          <button type="button" onClick={() => void sendTo(lost.map(({ target }) => target))} className={mainButton}>{t('retry')}</button>
        </div>
      )}
    </Dialog>
  );
}

/** My chats, the newest first. */
function Chats({ mark }: { mark: (target: Target) => ReactNode }) {
  const { t } = useTranslation('messages');
  const { data, isFetching, hasNextPage, fetchNextPage, refetch } = useConversations('main');
  if (!data) {
    return isFetching
      ? <p role="status" className="flex justify-center gap-3 py-8 text-sm text-muted"><LoaderCircle aria-hidden className="size-5 animate-spin" />{t('loadingList')}</p>
      : (
        <div role="alert" className="flex flex-col items-center gap-3 py-8 text-sm text-muted">
          {t('listFailed')}
          <button type="button" className={quietButton} onClick={() => void refetch()}>{t('retry')}</button>
        </div>
      );
  }
  // Nobody can write to a deleted account.
  const chats = withoutRepeats(data.pages.flatMap((part) => part.items)).filter(({ writing }) => writing !== 'GONE');
  if (chats.length === 0) return <p className="py-8 text-center text-sm text-muted">{t('typeName')}</p>;
  return (
    <>
      <ul>
        {chats.map(({ id, person, group }) => {
          const name = group?.name ?? person?.fullName ?? '';
          return (
            <li key={id}>
              <label className="flex cursor-pointer items-center gap-3 py-2 text-sm">
                {group ? <GroupAvatar url={group.photoUrl} className="size-11" /> : <Avatar url={person?.avatarUrl} className="size-11" />}
                <span className="min-w-0 flex-1 truncate font-semibold">{name}</span>
                {mark({ key: person?.id ?? id, name, conversationId: id })}
              </label>
            </li>
          );
        })}
      </ul>
      {hasNextPage && <button type="button" disabled={isFetching} onClick={() => void fetchNextPage()} className={`my-3 w-full ${quietButton}`}>{t('more')}</button>}
    </>
  );
}
