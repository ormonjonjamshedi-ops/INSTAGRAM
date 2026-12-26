// The reactions under a message. A press shows who has put them.
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Avatar } from '../../shared/ui/avatar';
import { quietButton } from '../../shared/ui/button-style';
import { Dialog } from '../../shared/ui/dialog';
import type { Reaction } from './api';

type ReactionsProps = { reactions: Reaction[]; isMine: boolean; onRemove?: () => void };

/** `isMine`: is the message mine? `onRemove` takes my reaction away, it is missing when I may not change it. */
export function Reactions({ reactions, isMine, onRemove }: ReactionsProps) {
  const { t } = useTranslation('messages');
  const [isOpen, setIsOpen] = useState(false);
  if (reactions.length === 0) return null;
  const emojis = [...new Set(reactions.map((one) => one.emoji))].join(' ');
  return (
    // The small label lies over the lower edge of the message. pl-12: past the photo of the person.
    <div className={`relative -mt-1.5 flex ${isMine ? 'justify-end pr-3' : 'pl-12'}`}>
      <button type="button" aria-haspopup="dialog" aria-label={t('reactions.show', { emojis })} onClick={() => setIsOpen(true)}
        className="flex cursor-pointer items-center gap-1 rounded-full border border-border bg-bg px-2 py-0.5 text-sm hover:bg-surface">
        {emojis}
        {reactions.length > 1 && <span className="text-xs text-muted tabular-nums">{reactions.length}</span>}
      </button>
      {isOpen && (
        <Dialog title={t('reactions.title')} close={t('close')} onClose={() => setIsOpen(false)}>
          <ul className="space-y-3 overflow-y-auto p-4">
            {reactions.map((one) => (
              <li key={one.user.id} className="flex items-center gap-3 text-sm">
                <Avatar url={one.user.avatarUrl} className="size-11" />
                <span className="min-w-0 flex-1">
                  <b className="block truncate font-semibold">{one.user.fullName}</b>
                  <span className="block truncate text-xs text-muted">{one.user.username}</span>
                </span>
                <span className="text-2xl">{one.emoji}</span>
                {one.isMine && onRemove && (
                  <button type="button" className={quietButton} onClick={() => {
                    setIsOpen(false);
                    onRemove();
                  }}>
                    {t('reactions.remove')}
                  </button>
                )}
              </li>
            ))}
          </ul>
        </Dialog>
      )}
    </div>
  );
}
