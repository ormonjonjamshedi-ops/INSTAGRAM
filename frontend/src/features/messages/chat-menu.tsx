// The button in the corner of a chat and its window: muting, deleting the chat from my list.
import { BellOff, Info, Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Dialog } from '../../shared/ui/dialog';
import { DeleteQuestion } from '../post/delete-question';
import { useClearChat, useMute, type Conversation } from './api';

export function ChatMenu({ conversation }: { conversation: Conversation }) {
  const { t } = useTranslation('messages');
  const [isOpen, setIsOpen] = useState(false);
  const title = t('chatMenu.title');
  return (
    <>
      <button type="button" aria-haspopup="dialog" aria-label={title} title={title} onClick={() => setIsOpen(true)}
        className="ml-auto shrink-0 cursor-pointer rounded-full p-1.5 hover:bg-surface">
        <Info aria-hidden className="size-6" />
      </button>
      {isOpen && (
        <Dialog title={title} close={t('close')} onClose={() => setIsOpen(false)}>
          <div className="p-4 text-sm">
            <MuteSwitch conversation={conversation} />
            {/* People leave a group in its own window. An empty chat is not in the list. */}
            {!conversation.group && conversation.last && <ClearChat id={conversation.id} />}
          </div>
        </Dialog>
      )}
    </>
  );
}

function MuteSwitch({ conversation: { id, isMuted = false } }: { conversation: Conversation }) {
  const { t } = useTranslation('messages');
  const { mutate, isPending, isError } = useMute(id);
  return (
    <>
      <label className="flex cursor-pointer items-center gap-3 rounded-lg px-2 py-3 hover:bg-surface">
        <BellOff aria-hidden className="size-5" />
        <span className="flex-1">{t('chatMenu.mute')}</span>
        <input type="checkbox" checked={isMuted} disabled={isPending} onChange={() => mutate(!isMuted)} className="size-5 cursor-pointer accent-accent" />
      </label>
      {isError && <p role="alert" className="px-2 pb-2">{t('actionFailed')}</p>}
    </>
  );
}

function ClearChat({ id }: { id: string }) {
  const { t } = useTranslation('messages');
  const router = useRouter();
  const [isAsking, setIsAsking] = useState(false);
  const { mutate, isPending, isError } = useClearChat(id, () => router.replace('/messages'));
  if (isAsking) {
    return (
      <div className="px-2 py-3">
        <DeleteQuestion question={t('chatMenu.clearQuestion')} yes={t('deleteYes')} cancel={t('cancel')} error={isError && t('actionFailed')}
          isPending={isPending} onYes={() => mutate()} onCancel={() => setIsAsking(false)} />
      </div>
    );
  }
  return (
    <button type="button" onClick={() => setIsAsking(true)} className="flex w-full cursor-pointer items-center gap-3 rounded-lg px-2 py-3 text-left hover:bg-surface">
      <Trash2 aria-hidden className="size-5" />
      {t('chatMenu.clear')}
    </button>
  );
}
