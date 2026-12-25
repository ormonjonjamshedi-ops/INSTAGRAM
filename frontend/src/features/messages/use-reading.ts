import { useEffect, useState } from 'react';
import { useMarkRead, type Conversation, type Message } from './api';

/** Tells the server that I have read the chat. Only while the page is really on the screen. */
export function useReading({ id, isUnread }: Conversation, messages: Message[]) {
  const isVisible = useIsVisible();
  const { mutate } = useMarkRead(id);
  const newest = messages.findLast((message) => !message.isMine)?.number;
  useEffect(() => {
    if (isVisible && isUnread && newest !== undefined) mutate(newest);
  }, [isVisible, isUnread, newest, mutate]);
}

/** false = the person looks at another tab. */
function useIsVisible(): boolean {
  const [isVisible, setIsVisible] = useState(() => document.visibilityState === 'visible');
  useEffect(() => {
    const look = () => setIsVisible(document.visibilityState === 'visible');
    document.addEventListener('visibilitychange', look);
    return () => document.removeEventListener('visibilitychange', look);
  }, []);
  return isVisible;
}
