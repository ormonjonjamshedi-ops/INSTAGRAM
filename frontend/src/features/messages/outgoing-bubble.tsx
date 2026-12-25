// My message that is not on the server yet: it is on its way, or it has failed and waits for "again".
import { CircleAlert } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { rowStyle } from './bubble-style';
import { MessageContent } from './message-content';
import type { Outgoing } from './outbox';

type OutgoingBubbleProps = { item: Outgoing; onRetry: () => void; onRemove: () => void };
const link = 'cursor-pointer font-semibold text-accent hover:opacity-70';

export function OutgoingBubble({ item: { content, state, reason }, onRetry, onRemove }: OutgoingBubbleProps) {
  const { t } = useTranslation('messages');
  return (
    <>
      <div className={`${rowStyle(true)} ${state === 'sending' ? 'opacity-60' : ''}`}>
        <span className="sr-only">{t('you')}</span>
        <MessageContent content={content} isMine />
        {state === 'failed' && <CircleAlert aria-hidden className="size-5 shrink-0 self-center" />}
      </div>
      {state === 'sending' && <p role="status" className="pr-2 text-right text-xs text-muted">{t('sending')}</p>}
      {state === 'failed' && (
        <p role="alert" className="flex flex-wrap justify-end gap-x-3 pt-1 pr-2 text-xs">
          {t(`failed.${reason ?? 'failed'}`)}
          <button type="button" onClick={onRetry} className={link}>{t('retry')}</button>
          <button type="button" onClick={onRemove} className={link}>{t('remove')}</button>
        </p>
      )}
    </>
  );
}
