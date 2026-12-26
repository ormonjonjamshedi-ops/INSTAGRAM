// The outbox: my messages that the server does not have yet. They stay here until they are sent or removed,
// also when I open another conversation. Loading the whole page again forgets them.
import { skipToken, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { api, ApiError } from '../../shared/api/client';
import { changeMessages, refreshConversation, type Content, type Message } from './api';

/** What the server needs to write a message. */
type Draft = { text: string | null } | { mediaId: string; isOnce?: true } | { postId: string } | { storyId: string; text?: string } | { forwardId: string };
const draftOf = ({ text, file, once }: Content): Draft => (file ? { mediaId: file.id, ...(once && { isOnce: true }) } : { text });

export type Outgoing = {
  id: string; // the message keeps this id on the server, so sending it twice writes it once
  content: Content;
  state: 'sending' | 'failed';
  reason?: 'noAnswer' | 'wait' | 'gone' | 'failed'; // why it has failed
};

const keyOf = (conversationId: string) => ['outbox', conversationId];

export function useOutbox(conversationId: string) {
  const client = useQueryClient();
  // Nothing is loaded here: the memory of the site is used as a simple shared place.
  const { data: items = [] } = useQuery<Outgoing[]>({
    queryKey: keyOf(conversationId), queryFn: skipToken, initialData: [], staleTime: Infinity, gcTime: Infinity,
  });
  const change = (id: string, changes: Partial<Outgoing>) => changeOutgoing(client, conversationId, id, changes);

  return {
    items,
    send(content: Content) {
      const outgoing: Outgoing = { id: crypto.randomUUID(), content, state: 'sending' };
      client.setQueryData<Outgoing[]>(keyOf(conversationId), (old = []) => [...old, outgoing]);
      void sendInLine(client, conversationId, outgoing);
    },
    retry(outgoing: Outgoing) {
      change(outgoing.id, { state: 'sending', reason: undefined });
      void sendInLine(client, conversationId, outgoing);
    },
    remove: (id: string) => removeOutgoing(client, conversationId, id),
  };
}

/** Messages go one after another, so they arrive in the order in which they were written. */
const lines = new WeakMap<QueryClient, Promise<void>>();

function sendInLine(client: QueryClient, conversationId: string, outgoing: Outgoing): Promise<void> {
  const line = (lines.get(client) ?? Promise.resolve()).then(() => sendNow(client, conversationId, outgoing));
  lines.set(client, line);
  return line;
}

async function sendNow(client: QueryClient, conversationId: string, { id, content }: Outgoing): Promise<void> {
  try {
    const message = await sendMessage(conversationId, id, draftOf(content));
    await changeMessages(client, conversationId, (messages, part) =>
      (part === 0 ? [message, ...messages.filter((old) => old.id !== id)] : messages));
    removeOutgoing(client, conversationId, id);
  } catch (error) {
    changeOutgoing(client, conversationId, id, { state: 'failed', reason: reasonOf(error) });
  }
  refreshConversation(client, conversationId);
}

export async function sendMessage(conversationId: string, id: string, draft: Draft): Promise<Message> {
  const body = { id, ...draft };
  return (await api<{ message: Message }>(`/conversations/${conversationId}/messages`, { method: 'POST', body })).message;
}

export function reasonOf(error: unknown): Outgoing['reason'] {
  if (!(error instanceof ApiError)) return 'failed';
  if (error.status === 0) return 'noAnswer';
  if (error.code === 'WAIT_FOR_ACCEPT') return 'wait';
  return error.code === 'PERSON_GONE' || error.status === 404 ? 'gone' : 'failed';
}

function changeOutgoing(client: QueryClient, conversationId: string, id: string, changes: Partial<Outgoing>) {
  client.setQueryData<Outgoing[]>(keyOf(conversationId), (items) => items?.map((item) => (item.id === id ? { ...item, ...changes } : item)));
}

function removeOutgoing(client: QueryClient, conversationId: string, id: string) {
  client.setQueryData<Outgoing[]>(keyOf(conversationId), (items) => items?.filter((item) => item.id !== id));
}
