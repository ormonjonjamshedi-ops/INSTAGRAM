// The player of a video asks for a part of the file: "Range: bytes=100-299".
export type Range = { start: number; end: number }; // both ends belong to the part

/** null = send the whole file, 'WRONG' = the file has no such part. */
export function readRange(header: string | undefined, size: number): Range | null | 'WRONG' {
  const found = /^bytes=(\d*)-(\d*)$/.exec(header ?? '');
  if (!found || (!found[1] && !found[2])) return null;
  const [first, last] = [found[1], found[2]];

  // "-500" means the last 500 bytes, "500-" means from byte 500 to the end.
  const start = first ? Number(first) : Math.max(0, size - Number(last));
  const end = first && last ? Math.min(Number(last), size - 1) : size - 1;
  return start > end ? 'WRONG' : { start, end };
}
