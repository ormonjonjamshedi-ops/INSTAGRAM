// One message in a chat, with its reactions. My own message can be deleted.
import { Forward, Smile, Trash2 } from 'lucide-react';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Avatar } from '../../shared/ui/avatar';
import { Dialog } from '../../shared/ui/dialog';
import type { Card } from '../follow/api';
import { DeleteQuestion } from '../post/delete-question';
import { useDeleteMessage, type Message } from './api';
import { rowStyle } from './bubble-style';
import { ForwardDialog } from './forward-dialog';
import { MessageContent } from './message-content';
import { OnceMessage } from './once-look';
import { ReactionBar } from './reaction-bar';
import { Reactions } from './reactions';
import { useReact } from './use-react';
import { useTouch } from './use-touch';

type MessageBubbleProps = {
  conversationId: string;
  isGroup: boolean;
  person: Card | null;
  message: Message;
  canReact: boolean;
  hasName: boolean; // in a group the name stands above the first message of a person
  isLastOfGroup: boolean; // the small photo stands only at the last message of a person
};

export function MessageBubble({ conversationId, isGroup, person, message, canReact, hasName, isLastOfGroup }: MessageBubbleProps) {
  const { t } = useTranslation('messages');
  const [isAsking, setIsAsking] = useState(false); // "delete it?"
  const [isForwarding, setIsForwarding] = useState(false);
  const [place, setPlace] = useState<DOMRect | null>(null); // where the row of emojis stands, null = it is closed
  const content = useRef<HTMLDivElement>(null);
  const { mine, hasFailed, press } = useReact(conversationId, message);
  const { isMine, kind, file, reactions = [], isForwarded, once } = message;
  const canForward = !once && !(kind === 'POST' && !message.post) && !(kind === 'STORY' && !message.story);

  const openBar = () => setPlace(content.current!.firstElementChild!.getBoundingClientRect());
  const touch = useTouch({
    // A video, a post and a story have their own presses.
    onDouble: kind === 'TEXT' || file?.kind === 'IMAGE' ? () => press('❤️') : undefined,
    onLong: openBar,
  });
  return (
    <>
      {hasName && !isMine && <p aria-hidden className="truncate pt-1 pb-0.5 pl-12 text-xs text-muted">{person?.fullName ?? t('deletedUser')}</p>}
      {isForwarded && (
        <p className={`flex items-center gap-1 pt-1 pb-0.5 text-xs text-muted ${isMine ? 'justify-end pr-2' : 'pl-12'}`}>
          <Forward aria-hidden className="size-3.5" />
          {t('forward.mark')}
        </p>
      )}
      <div className={rowStyle(isMine)}>
        {!isMine && (isLastOfGroup ? <Avatar url={person?.avatarUrl} className="size-7" /> : <span className="w-7 shrink-0" />)}
        <span className="sr-only">{isMine ? t('you') : person?.fullName ?? t('deletedUser')}</span>
        {/* contents: this box only hears the presses, it takes no place in the row */}
        <div ref={content} {...(canReact && touch)} className={`contents ${canReact ? 'max-md:select-none max-md:[-webkit-touch-callout:none]' : ''}`}>
          {once
            ? <OnceMessage conversationId={conversationId} message={message} once={once} isGroup={isGroup} />
            : <MessageContent content={message} isMine={isMine} />}
        </div>
        {canReact && (
          // On a phone a long press opens the row, so the button is only for screen readers there.
          <button type="button" aria-haspopup="dialog" aria-label={t('reactions.choose')} title={t('reactions.choose')} onClick={openBar}
            className="cursor-pointer self-center rounded-full p-1.5 text-muted hover:text-text focus-visible:opacity-100 max-md:sr-only md:opacity-0 md:group-hover:opacity-100">
            <Smile aria-hidden className="size-4" />
          </button>
        )}
        {/* A computer shows these two buttons under the mouse, a phone shows them always. */}
        {canForward && (
          <button type="button" aria-haspopup="dialog" aria-label={t('forward.title')} title={t('forward.title')} onClick={() => setIsForwarding(true)}
            className="cursor-pointer self-center rounded-full p-1.5 text-muted hover:text-text focus-visible:opacity-100 md:opacity-0 md:group-hover:opacity-100">
            <Forward aria-hidden className="size-4" />
          </button>
        )}
        {isMine && (
          <button type="button" aria-label={t('delete')} title={t('delete')} onClick={() => setIsAsking(true)}
            className="cursor-pointer self-center rounded-full p-1.5 text-muted hover:text-text focus-visible:opacity-100 md:opacity-0 md:group-hover:opacity-100">
            <Trash2 aria-hidden className="size-4" />
          </button>
        )}
        {isForwarding && <ForwardDialog messageId={message.id} onClose={() => setIsForwarding(false)} />}
        {isAsking && <AskDelete conversationId={conversationId} id={message.id} onClose={() => setIsAsking(false)} />}
      </div>
      <Reactions reactions={reactions} isMine={isMine} onRemove={canReact && mine ? () => press(mine) : undefined} />
      {hasFailed && <p role="alert" className={`pt-1 text-xs ${isMine ? 'pr-2 text-right' : 'pl-12'}`}>{t('reactions.failed')}</p>}
      {place && (
        <ReactionBar place={place} isMine={isMine} chosen={mine} onClose={() => setPlace(null)} onChoose={(emoji) => {
          setPlace(null);
          press(emoji);
        }} />
      )}
    </>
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
