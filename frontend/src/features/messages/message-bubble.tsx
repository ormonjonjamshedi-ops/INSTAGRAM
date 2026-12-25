// One message in a chat. My own message can be deleted.
import { Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Avatar } from '../../shared/ui/avatar';
import { Dialog } from '../../shared/ui/dialog';
import type { Card } from '../follow/api';
import { DeleteQuestion } from '../post/delete-question';
import { useDeleteMessage, type Message } from './api';
import { rowStyle } from './bubble-style';
import { MessageContent } from './message-content';

type MessageBubbleProps = {
  conversationId: string;
  person: Card | null;
  message: Message;
  isLastOfGroup: boolean; // the small photo stands only at the last message of a person
};

export function MessageBubble({ conversationId, person, message, isLastOfGroup }: MessageBubbleProps) {
  const { t } = useTranslation('messages');
  const [isAsking, setIsAsking] = useState(false); // "delete it?"
  const { isMine } = message;
  return (
    <div className={rowStyle(isMine)}>
      {!isMine && (isLastOfGroup ? <Avatar url={person?.avatarUrl} className="size-7" /> : <span className="w-7 shrink-0" />)}
      <span className="sr-only">{isMine ? t('you') : person?.fullName ?? t('deletedUser')}</span>
      <MessageContent content={message} isMine={isMine} />
      {isMine && (
        // A computer shows the button under the mouse, a phone shows it always.
        <button type="button" aria-label={t('delete')} title={t('delete')} onClick={() => setIsAsking(true)}
          className="cursor-pointer self-center rounded-full p-1.5 text-muted hover:text-text focus-visible:opacity-100 md:opacity-0 md:group-hover:opacity-100">
          <Trash2 aria-hidden className="size-4" />
        </button>
      )}
      {isAsking && <AskDelete conversationId={conversationId} id={message.id} onClose={() => setIsAsking(false)} />}
    </div>
  );
}

function AskDelete({ conversationId, id, onClose }: { conversationId: string; id: string; onClose: () => void }) {
  const { t } = useTranslation('messages');
  const { mutate, isPending, isError } = useDeleteMessage(conversationId, id);
  return (
    <Dialog title={t('delete')} close={t('close')} onClose={onClose}>
      <div className="p-4">
        <DeleteQuestion question={t('deleteQuestion')} yes={t('deleteYes')} cancel={t('cancel')} error={isError && t('actionFailed')}
          isPending={isPending} onYes={() => mutate()} onCancel={onClose} />
      </div>
    </Dialog>
  );
}
