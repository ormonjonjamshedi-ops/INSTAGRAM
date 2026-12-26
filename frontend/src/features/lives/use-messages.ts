// Комментарии и сердца эфира. Они живут только на экране: сервер их не хранит.
import { useCallback, useState } from 'react';
import type { LiveMessage } from './api';

export type LiveComment = Extract<LiveMessage, { kind: 'comment' }>;

const MAX_COMMENTS = 50;
const MAX_HEARTS = 20; // больше на экране не видно, а телефону тяжело

export function useMessages() {
  const [comments, setComments] = useState<LiveComment[]>([]);
  const [hearts, setHearts] = useState<string[]>([]);

  const add = useCallback((message: LiveMessage) => {
    if (message.kind === 'comment') setComments((old) => [...old, message].slice(-MAX_COMMENTS));
    else setHearts((old) => [...old, message.id].slice(-MAX_HEARTS));
  }, []);
  const removeHeart = useCallback((id: string) => setHearts((old) => old.filter((one) => one !== id)), []);
  const clear = useCallback(() => {
    setComments([]);
    setHearts([]);
  }, []);

  return { comments, hearts, add, removeHeart, clear };
}
