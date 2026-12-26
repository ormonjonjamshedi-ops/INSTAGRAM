import { useTranslation } from 'react-i18next';
import type { Message } from './api';
import { useEventText } from './event-line';

/** Shows a message in one line for the list: "You: hello". */
export function useSnippet() {
  const { t } = useTranslation('messages');
  const eventText = useEventText();
  return (message: Message, isInGroup = false) => {
    if (message.kind === 'EVENT') return eventText(message);
    const text = message.text ?? t(nameOf(message));
    if (message.isMine) return t('mine', { text });
    return isInGroup ? `${message.sender?.fullName ?? t('deletedUser')}: ${text}` : text;
  };
}

function nameOf({ kind, file, once, post }: Message) {
  if (once) return once.kind === 'VIDEO' ? 'once.video' : 'once.photo';
  if (kind === 'POST' && post?.product) return 'product';
  if (kind === 'POST') return post?.isReel ? 'reel' : 'post';
  if (kind === 'STORY') return 'story';
  if (file?.kind === 'AUDIO') return 'voice';
  return file?.kind === 'VIDEO' ? 'video' : 'photo';
}
