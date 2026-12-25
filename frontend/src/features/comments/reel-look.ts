// The comments of a reel look different from the ones in the feed. A comment learns from here where it stands.
import { createContext } from 'react';
import type { CommentView } from './api';

export type ReelLook = {
  authorId: string; // who made the reel
  rings: ReadonlyMap<string, 'new' | 'seen'>; // the people with stories
  onAnswer: (target: CommentView, mainId: string) => void; // a reply is written in the field at the bottom
};

/** null: not a reel. */
export const ReelLookContext = createContext<ReelLook | null>(null);
