// Photos and videos in a chat. A chosen file is loaded to the server at once, but it goes as a message only after "send".
import { useEffect, useState } from 'react';
import { useUploadList, type UploadItem } from '../media/use-upload-list';
import type { Content } from './api';
import { useOutbox } from './outbox';

export type FileSending = ReturnType<typeof useFileSending>;

function contentOf({ kind, media }: UploadItem, isOnce: boolean): Content {
  const fileKind = kind === 'photo' ? 'IMAGE' : 'VIDEO';
  return {
    // We know the real size only after the server has shown the message.
    kind: 'FILE', text: null, post: null, story: null, file: { ...media!, kind: fileKind, width: 0, height: 0, durationSec: null },
    once: isOnce ? { kind: fileKind, isOpened: false, viewCount: 0 } : null,
  };
}

/** `chosen` are the files that wait for "send", `leaving` are on their way. Leaving the chat stops them all. */
export function useFileSending(conversationId: string) {
  const list = useUploadList({ maxFiles: Infinity });
  const outbox = useOutbox(conversationId);
  const [sent, setSent] = useState<Record<string, { isOnce: boolean }>>({}); // the key of a file → how it goes
  const { items, take } = list;
  const chosen = items.filter(({ key }) => !sent[key]);
  const leaving = items.filter(({ key }) => sent[key]);

  useEffect(() => {
    for (const item of leaving) {
      if (item.state !== 'ready') continue;
      outbox.send(contentOf(item, sent[item.key]!.isOnce));
      take(item.key);
    }
  }); // it does nothing while no file is ready

  function sendChosen(isOnce: boolean) {
    setSent({ ...sent, ...Object.fromEntries(chosen.map(({ key }) => [key, { isOnce }])) });
  }
  return { ...list, chosen, leaving, sendChosen };
}
