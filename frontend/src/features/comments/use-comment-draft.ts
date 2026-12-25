// A new comment: its text, its photo and sending. Both forms use it, only their look is different.
import { useLayoutEffect, useRef, useState } from 'react';
import { useUploadList } from '../media/use-upload-list';
import { isStatus } from '../post/api';
import { countLetters } from '../post/count-letters';
import { useAddComment } from './api';

export const MAX_TEXT = 500;
const COUNTER_FROM = MAX_TEXT - 50; // the counter appears when 50 letters are left

/** `mainId` is the comment that gets the reply, null means a comment of the post itself. */
export function useCommentDraft(postId: string, mainId: string | null, onAdded: () => void) {
  const field = useRef<HTMLTextAreaElement>(null);
  const [text, setText] = useState('');
  const photos = useUploadList({ onlyPhotos: true });
  const photo = photos.items.at(-1);
  const { send, isPending, error } = useAddComment(postId, mainId);
  const length = countLetters(text);
  const isTooLong = length > MAX_TEXT;
  const isEmpty = length === 0 && !photo;

  // One line at first. The field grows with the text. In a window that is not shown yet
  // the height is 0, then min-h-6 of the field keeps the one line.
  useLayoutEffect(() => {
    const { style } = field.current!;
    style.height = 'auto'; // without this it never gets smaller
    style.height = `${field.current!.scrollHeight}px`;
  }, [text]);

  /** A comment has one photo: the new one takes the place of the old one. */
  function choosePhoto(file: File) {
    photos.items.forEach(({ key }) => photos.remove(key));
    photos.add([file]);
  }

  function clear() {
    setText('');
    photos.items.forEach(({ key }) => photos.remove(key));
    photos.add([]); // forgets the errors of the old photo
  }

  return {
    field, text, setText, photos, choosePhoto, length, isTooLong, isPending, isEmpty,
    canSend: !isEmpty && !isTooLong && (!photo || photo.state === 'ready'),
    showsCounter: length >= COUNTER_FROM,
    failure: error && !isPending ? reasonOf(error) : null,
    send: () => send({ text, mediaId: photo?.media?.id }, () => { clear(); onAdded(); }),
  };
}

/** Why was the comment not written? Every reason has its own text. */
function reasonOf(error: Error): 'noAnswer' | 'gone' | 'failed' {
  if (isStatus(error, 0)) return 'noAnswer';
  return isStatus(error, 404) ? 'gone' : 'failed';
}
