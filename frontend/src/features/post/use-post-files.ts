// The files of a post on the screen: those already in the post, the new ones, and their order.
import { useState } from 'react';
import { useUploadList, type UploadItem } from '../media/use-upload-list';

export const MAX_FILES = 10;

/** `saved` are the files that the post already has. A new post has none. */
export function usePostFiles(saved: UploadItem[], isReel = false) {
  const uploads = useUploadList(isReel ? { onlyVideos: true, maxFiles: 1 } : {});
  const [removed, setRemoved] = useState<string[]>([]); // keys of saved files
  const [order, setOrder] = useState<string[]>([]); // keys, as the person has put them

  // A key that is not in the order is a new file: it stands at the end.
  const place = (key: string) => (order.includes(key) ? order.indexOf(key) : order.length);
  const files = [...saved.filter(({ key }) => !removed.includes(key)), ...uploads.items]
    .sort((a, b) => place(a.key) - place(b.key));

  /** step -1 = one place earlier, 1 = one place later */
  function move(key: string, step: 1 | -1) {
    const keys = files.map((file) => file.key);
    const from = keys.indexOf(key);
    const neighbour = keys[from + step];
    if (!neighbour) return; // it is the first or the last one already
    keys[from] = neighbour;
    keys[from + step] = key;
    setOrder(keys);
  }

  function remove(key: string) {
    if (saved.some((file) => file.key === key)) setRemoved([...removed, key]);
    else uploads.remove(key);
  }

  const { add, retry, refused, isTooMany } = uploads;
  return { files, add, remove, retry, move, refused, isTooMany };
}
