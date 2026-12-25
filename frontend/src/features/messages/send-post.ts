// Sends a post or a story to several people, and a text after it if there is one.
import { useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import type { Card } from '../follow/api';
import { openConversation, refreshConversation } from './api';
import { reasonOf, sendMessage, type Outgoing } from './outbox';

export type Shared = { postId: string } | { storyId: string };

export type Lost = {
  person: Card;
  reason: Outgoing['reason'];
  hasPost: boolean; // the post or the story has come, only the text has not
};

/** Sends to people one after another. `lost` are those who did not get everything. */
export function useSendPost(what: Shared) {
  const client = useQueryClient();
  const [state, setState] = useState<'choosing' | 'sending' | 'done'>('choosing');
  const [lost, setLost] = useState<Lost[]>([]);
  // The same message to a person always has the same id, so a second try does not write it twice.
  const ids = useRef(new Map<string, string>());
  function idOf(name: string): string {
    const id = ids.current.get(name) ?? crypto.randomUUID();
    ids.current.set(name, id);
    return id;
  }

  /** Returns those who did not get everything. */
  async function sendTo(people: Card[], typedText = ''): Promise<Lost[]> {
    const text = typedText.trim();
    setState('sending');
    const notSent: Lost[] = [];
    for (const person of people) {
      let hasPost = false;
      try {
        const conversation = await openConversation(person.id);
        await sendMessage(conversation.id, idOf(`post ${person.id}`), what);
        hasPost = true;
        refreshConversation(client, conversation.id);
        if (text) {
          await sendMessage(conversation.id, idOf(`text ${person.id}`), { text });
          refreshConversation(client, conversation.id);
        }
      } catch (error) {
        notSent.push({ person, reason: reasonOf(error), hasPost });
      }
    }
    setLost(notSent);
    setState('done');
    return notSent;
  }
  return { state, lost, sendTo };
}
