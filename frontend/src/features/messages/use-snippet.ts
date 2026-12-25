import { useTranslation } from 'react-i18next';
import type { Message } from './api';

/** Shows a message in one line for the list: "You: hello". */
export function useSnippet() {
  const { t } = useTranslation('messages');
  return (message: Pick<Message, 'isMine' | 'text'>) => {
    const text = message.text ?? '';
    return message.isMine ? t('mine', { text }) : text;
  };
}
