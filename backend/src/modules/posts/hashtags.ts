// Finds the hashtags in the text of a post.

// The database cannot search by very long names, so a longer word is only text.
const MAX_LENGTH = 100;

/** The same letter can be written in two ways, for example "й" and "и" with a mark. NFC makes them equal. The search needs it too. */
export const sameSpelling = (text: string) => text.normalize('NFC').toLowerCase().normalize('NFC');

/** "#Душанбе ва #душанбе" gives ["душанбе"]. */
export function findHashtags(caption: string): string[] {
  const text = sameSpelling(caption);
  // \p{L} = a letter of any language, \p{M} = a mark on a letter, \p{Nd} = a digit
  const names = [...text.matchAll(/#([\p{L}\p{M}\p{Nd}_]+)/gu)].map((found) => found[1]!);
  return [...new Set(names)].filter((name) => [...name].length <= MAX_LENGTH);
}
