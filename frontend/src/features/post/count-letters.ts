/** Counts as the server does: a new line is one letter, spaces around the text do not count. */
export function countLetters(text: string): number {
  return text.replaceAll('\r\n', '\n').trim().length;
}
