// A line in the middle of a chat: "Anna added Ivan", "Call · 1:05".
import { useTranslation } from 'react-i18next';
import { useMe } from '../auth/use-me';
import type { Message } from './api';
import { clockOf } from './time';

/** Gives the text of such a line. The words are different when it is about me. */
export function useEventText() {
  const { t } = useTranslation('messages');
  const me = useMe();
  return ({ event, isMine, sender, target, text, durationSec }: Message) => {
    const who = isMine ? '_mine' : target && target.id === me?.id ? '_me' : '';
    return t(`group.events.${event}${who}`, {
      name: sender?.fullName ?? t('deletedUser'), target: target?.fullName ?? t('deletedUser'), text, length: clockOf(durationSec ?? 0),
    });
  };
}

export function EventLine({ message }: { message: Message }) {
  const eventText = useEventText();
  return <p className="px-6 py-2 text-center text-xs wrap-anywhere text-muted">{eventText(message)}</p>;
}
