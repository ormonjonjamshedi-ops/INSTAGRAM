// "Share" of a post: copy its link or send it to people.
import { useQueryClient } from '@tanstack/react-query';
import { Link as LinkIcon } from 'lucide-react';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { mainButton } from '../../shared/ui/button-style';
import { Dialog } from '../../shared/ui/dialog';
import type { Card } from '../follow/api';
import { CopyLink } from '../post/copy-link';
import { openConversation, refreshConversation } from './api';
import { FindPeople } from './find-people';
import { reasonOf, sendMessage, type Outgoing } from './outbox';

const MAX_PEOPLE = 10;
type Lost = { person: Card; reason: Outgoing['reason'] };

export function ShareDialog({ postId, onClose }: { postId: string; onClose: () => void }) {
  const { t } = useTranslation('messages');
  const [text, setText] = useState('');
  const [chosen, setChosen] = useState<Card[]>([]);
  const { state, lost, sendTo } = useSendPost(postId);

  const isChosen = (person: Card) => chosen.some(({ id }) => id === person.id);
  const change = (person: Card) =>
    setChosen(isChosen(person) ? chosen.filter(({ id }) => id !== person.id) : [...chosen, person]);

  return (
    <Dialog title={t('share.title')} close={t('close')} onClose={onClose}>
      <div className="border-b border-border px-4 py-2"><CopyLink postId={postId} icon={LinkIcon} /></div>
      {state === 'choosing' && (
        <>
          <FindPeople text={text} onText={setText} action={(person) => (
            <input type="checkbox" checked={isChosen(person)} disabled={!isChosen(person) && chosen.length >= MAX_PEOPLE} onChange={() => change(person)}
              aria-label={t('share.pick', { name: person.username })} className="size-5 cursor-pointer accent-accent disabled:cursor-not-allowed" />
          )} />
          {chosen.length > 0 && (
            <footer className="border-t border-border p-3">
              {chosen.length >= MAX_PEOPLE && <p role="status" className="pb-2 text-center text-xs text-muted">{t('share.tooMany', { max: MAX_PEOPLE })}</p>}
              <button type="button" onClick={() => void sendTo(chosen)} className={`w-full ${mainButton}`}>{t('share.send', { number: chosen.length })}</button>
            </footer>
          )}
        </>
      )}
      {state === 'sending' && <p role="status" className="p-8 text-center text-sm text-muted">{t('sending')}</p>}
      {state === 'done' && lost.length === 0 && <p role="status" className="p-8 text-center text-sm">{t('share.done')}</p>}
      {state === 'done' && lost.length > 0 && (
        <div role="alert" className="space-y-3 p-4 text-sm">
          <p className="font-semibold">{t('share.lost')}</p>
          <ul className="space-y-1 wrap-anywhere">
            {lost.map(({ person, reason }) => <li key={person.id}>{person.username}: {t(`failed.${reason ?? 'failed'}`)}</li>)}
          </ul>
          <button type="button" onClick={() => void sendTo(lost.map(({ person }) => person))} className={mainButton}>{t('retry')}</button>
        </div>
      )}
    </Dialog>
  );
}

/** Sends the post to people one after another. `lost` are those who did not get it. */
function useSendPost(postId: string) {
  const client = useQueryClient();
  const [state, setState] = useState<'choosing' | 'sending' | 'done'>('choosing');
  const [lost, setLost] = useState<Lost[]>([]);
  // The message to a person always has the same id, so a second try does not write it twice.
  const ids = useRef(new Map<string, string>());

  async function sendTo(people: Card[]) {
    setState('sending');
    const notSent: Lost[] = [];
    for (const person of people) {
      const messageId = ids.current.get(person.id) ?? crypto.randomUUID();
      ids.current.set(person.id, messageId);
      try {
        const conversation = await openConversation(person.id);
        await sendMessage(conversation.id, messageId, { postId });
        refreshConversation(client, conversation.id);
      } catch (error) {
        notSent.push({ person, reason: reasonOf(error) });
      }
    }
    setLost(notSent);
    setState('done');
  }
  return { state, lost, sendTo };
}
