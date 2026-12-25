// Sends a copy of a message to several chats and people.
import { useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { openConversation, refreshConversation } from './api';
import { reasonOf, sendMessage, type Outgoing } from './outbox';

/** Where to send. `key` is the id of the person, or of the chat when it is a group. */
export type Target = { key: string; name: string; conversationId?: string };
type Lost = { target: Target; reason: Outgoing['reason'] };

/** Sends one after another. `lost` are those who did not get it. */
export function useForward(messageId: string) {
  const client = useQueryClient();
  const [state, setState] = useState<'choosing' | 'sending' | 'done'>('choosing');
  const [lost, setLost] = useState<Lost[]>([]);
  // The copy for one chat always has the same id, so a second try does not write it twice.
  const ids = useRef(new Map<string, string>());

  async function sendTo(targets: Target[]) {
    setState('sending');
    const notSent: Lost[] = [];
    for (const target of targets) {
      const id = ids.current.get(target.key) ?? crypto.randomUUID();
      ids.current.set(target.key, id);
      try {
        const conversationId = target.conversationId ?? (await openConversation(target.key)).id;
        await sendMessage(conversationId, id, { forwardId: messageId });
        refreshConversation(client, conversationId);
      } catch (error) {
        notSent.push({ target, reason: reasonOf(error) });
      }
    }
    setLost(notSent);
    setState('done');
  }
  return { state, lost, sendTo };
}
