// "Interested" and "Not interested". The marks live only in this browser: the server has no table for them.
import { useState } from 'react';
import type { PostView } from '../post/api';
import type { ReelView } from './api';

/** One mark for one reel. The topics are its author and its hashtags. */
type Mark = { isGood: boolean; topics: string[] };
export type Marks = Record<string, Mark>; // the key is the id of the post

const MAX_MARKS = 300; // the oldest ones are forgotten
const storageKey = (myId: string) => `lahza.reels.${myId}`;

const topicsOf = ({ author, hashtags }: PostView) => [`@${author.id}`, ...hashtags.map((name) => `#${name}`)];

/** Above zero: more reels like this one, please. Below zero: fewer. */
export function interestIn(marks: Marks, post: PostView): number {
  const topics = topicsOf(post);
  return Object.values(marks).reduce((sum, mark) =>
    sum + mark.topics.filter((topic) => topics.includes(topic)).length * (mark.isGood ? 1 : -1), 0);
}

/**
 * Hides the reels I do not want and moves the wanted ones forward inside each part of the list.
 * `seen` are the ids I have already passed. Their places never change.
 * `keptId` is shown in any case: I have opened its link myself.
 */
export function arrange(parts: ReelView[][], marks: Marks, seen: string[], keptId?: string): ReelView[] {
  const isShown = ({ post }: ReelView) => post.id === keptId || marks[post.id]?.isGood !== false;
  // Two parts can have the same reel: the reel of the link, or a new reel has moved the parts. The first one stays.
  const all = new Map(parts.flat().reverse().map((reel) => [reel.post.id, reel]));
  const passed = seen.flatMap((id) => all.get(id) ?? []).filter(isShown);
  const rest = parts.flatMap((part) => part
    .filter((reel) => isShown(reel) && !seen.includes(reel.post.id) && all.get(reel.post.id) === reel)
    .map((reel) => ({ reel, interest: interestIn(marks, reel.post) }))
    .sort((a, b) => b.interest - a.interest) // equal ones stay as they were: new first
    .map(({ reel }) => reel));
  return [...passed, ...rest];
}

export function useMarks(myId: string) {
  const [marks, setMarks] = useState(() => readMarks(myId));

  function change(next: Marks) {
    const kept = Object.fromEntries(Object.entries(next).slice(-MAX_MARKS));
    setMarks(kept);
    try {
      localStorage.setItem(storageKey(myId), JSON.stringify(kept));
    } catch {
      // The storage is blocked: the marks work until the page is closed.
    }
  }

  return {
    marks,
    add: (post: PostView, isGood: boolean) => change({ ...marks, [post.id]: { isGood, topics: topicsOf(post) } }),
    remove: (postId: string) => change(Object.fromEntries(Object.entries(marks).filter(([id]) => id !== postId))),
  };
}

function readMarks(myId: string): Marks {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(storageKey(myId)) ?? '{}');
    if (typeof saved !== 'object' || saved === null) return {};
    // Somebody may have changed the storage by hand.
    return Object.fromEntries(Object.entries(saved as Marks).filter(([, mark]) => typeof mark?.isGood === 'boolean' && Array.isArray(mark.topics)));
  } catch {
    return {};
  }
}
