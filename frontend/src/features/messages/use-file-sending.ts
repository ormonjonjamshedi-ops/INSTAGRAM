// Photos and videos in a chat: a chosen file is loaded to the server and goes as a message by itself.
import { useEffect } from 'react';
import { useUploadList, type UploadItem } from '../media/use-upload-list';
import type { Content } from './api';
import { useOutbox } from './outbox';

export type FileSending = ReturnType<typeof useFileSending>;

const contentOf = ({ kind, media }: UploadItem): Content => ({
  // We know the real size only after the server has shown the message.
  kind: 'FILE', text: null, post: null, story: null, file: { ...media!, kind: kind === 'photo' ? 'IMAGE' : 'VIDEO', width: 0, height: 0, durationSec: null },
});

/** `items` are the files on their way to the server. Leaving the chat stops them. */
export function useFileSending(conversationId: string) {
  const list = useUploadList();
  const outbox = useOutbox(conversationId);
  const { items, take } = list;
  useEffect(() => {
    for (const item of items) {
      if (item.state !== 'ready') continue;
      outbox.send(contentOf(item));
      take(item.key);
    }
  }); // it does nothing while no file is ready
  return list;
}
