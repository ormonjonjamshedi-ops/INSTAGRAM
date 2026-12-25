// The text of a new comment: its length, its field and sending. Both forms use it, only their look is different.
import { useLayoutEffect, useRef, useState } from 'react';
import { isStatus } from '../post/api';
import { countLetters } from '../post/count-letters';
import { useAddComment } from './api';

export const MAX_TEXT = 500;
const COUNTER_FROM = MAX_TEXT - 50; // the counter appears when 50 letters are left

/** `mainId` is the comment that gets the reply, null means a comment of the post itself. */
export function useCommentDraft(postId: string, mainId: string | null, onAdded: () => void) {
  const field = useRef<HTMLTextAreaElement>(null);
  const [text, setText] = useState('');
  const { send, isPending, error } = useAddComment(postId, mainId);
  const length = countLetters(text);
  const isTooLong = length > MAX_TEXT;

  // One line at first. The field grows with the text. In a window that is not shown yet
  // the height is 0, then min-h-6 of the field keeps the one line.
  useLayoutEffect(() => {
    const { style } = field.current!;
    style.height = 'auto'; // without this it never gets smaller
    style.height = `${field.current!.scrollHeight}px`;
  }, [text]);

  return {
    field, text, setText, length, isTooLong, isPending,
    showsCounter: length >= COUNTER_FROM,
    failure: error && !isPending ? reasonOf(error) : null,
    send: () => send(text, () => { setText(''); onAdded(); }),
  };
}

/** Why was the comment not written? Every reason has its own text. */
function reasonOf(error: Error): 'noAnswer' | 'gone' | 'failed' {
  if (isStatus(error, 0)) return 'noAnswer';
  return isStatus(error, 404) ? 'gone' : 'failed';
}
