// "Is writing…": telling the server about my letters, and remembering who is writing to me.
import { skipToken, useQuery, type QueryClient } from '@tanstack/react-query';
import { useRef } from 'react';
import { api } from '../../shared/api/client';

const TELL_EVERY = 3_000;
const SHOW_FOR = 5_000; // longer than TELL_EVERY, so the line does not blink

/** The id of a person → the time of his last signal. */
type Writers = Record<string, number>;
const keyOf = (conversationId: string) => ['typing', conversationId];

/** The ids of those who are writing right now. */
export function useWriters(conversationId: string): string[] {
  // Nothing is loaded here: the memory of the site is used as a simple shared place.
  const { data = {} } = useQuery<Writers>({ queryKey: keyOf(conversationId), queryFn: skipToken });
  return Object.keys(data);
}

/** A signal has come: this person is writing. */
export function showWriter(client: QueryClient, conversationId: string, userId: string) {
  const now = Date.now();
  client.setQueryData<Writers>(keyOf(conversationId), (old) => ({ ...old, [userId]: now }));
  setTimeout(() => {
    client.setQueryData<Writers>(keyOf(conversationId), (old) => {
      if (old?.[userId] !== now) return old; // a newer signal has come, or he is not in the list any more
      return Object.fromEntries(Object.entries(old).filter(([id]) => id !== userId));
    });
  }, SHOW_FOR);
}

/** A message has come, so its author is not writing any more. */
export const forgetWriters = (client: QueryClient, conversationId: string) =>
  client.setQueryData<Writers>(keyOf(conversationId), (old) => old && {});

/** Call the result after every change of the field. */
export function useTellTyping(conversationId: string) {
  const lastTime = useRef(0);
  return (text: string) => {
    if (text === '' || Date.now() - lastTime.current < TELL_EVERY) return;
    lastTime.current = Date.now();
    // It is only a hint: when it does not arrive, nothing bad happens.
    api(`/conversations/${conversationId}/typing`, { method: 'POST' }).catch(() => {});
  };
}
