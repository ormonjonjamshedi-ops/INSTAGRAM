// My reaction to a message. It is seen at once and comes back when the server does not take it.
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../../shared/api/client';
import { useMe } from '../auth/use-me';
import { changeMessages, refreshConversation, type Message, type Reaction } from './api';

export function useReact(conversationId: string, { id, reactions = [] }: Message) {
  const client = useQueryClient();
  const me = useMe();
  const mine = reactions.find((one) => one.isMine)?.emoji;
  const mutationKey = ['react', id];
  const show = (next: Reaction[]) =>
    changeMessages(client, conversationId, (messages) => messages.map((message) => (message.id === id ? { ...message, reactions: next } : message)));

  const { mutate, isError } = useMutation({
    mutationKey,
    scope: { id: `react-${id}` }, // one after another: the last press wins on the server too
    mutationFn: (emoji: string | null) =>
      api(`/messages/${id}/reaction`, emoji ? { method: 'PUT', body: { emoji } } : { method: 'DELETE' }),
    onMutate: async (emoji) => {
      const others = reactions.filter((one) => !one.isMine);
      await show(emoji && me ? [...others, { emoji, isMine: true, user: { id: me.id, username: me.username, fullName: me.fullName, avatarUrl: me.avatarUrl } }] : others);
      return reactions;
    },
    onError: (_error, _emoji, before) => before && show(before),
    onSettled: () => {
      // While I press again, the answer to the first press must not be shown.
      if (client.isMutating({ mutationKey }) === 1) refreshConversation(client, conversationId);
    },
  });

  /** The same emoji again takes it away. */
  return { mine, hasFailed: isError, press: (emoji: string) => mutate(emoji === mine ? null : emoji) };
}
