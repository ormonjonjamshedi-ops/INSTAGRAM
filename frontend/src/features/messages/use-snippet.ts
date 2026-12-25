import { useTranslation } from 'react-i18next';
import type { Message } from './api';

/** Shows a message in one line for the list: "You: hello". */
export function useSnippet() {
  const { t } = useTranslation('messages');
  return (message: Message) => {
    const text = message.text ?? t(nameOf(message));
    return message.isMine ? t('mine', { text }) : text;
  };
}

function nameOf({ kind, file, post }: Message) {
  if (kind === 'POST') return post?.isReel ? 'reel' : 'post';
  if (kind === 'STORY') return 'story';
  if (file?.kind === 'AUDIO') return 'voice';
  return file?.kind === 'VIDEO' ? 'video' : 'photo';
}
