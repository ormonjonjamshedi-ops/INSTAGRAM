// What is this file? We look at the first bytes, because the name of a file can lie. The server does the same.
export type FileKind = 'photo' | 'video';

const MB = 1024 * 1024;

/** The biggest file that a user may choose, and the error for a bigger one. */
export const limits = {
  photo: { bytes: 10 * MB, error: 'FILE_TOO_LARGE' },
  video: { bytes: 50 * MB, error: 'VIDEO_TOO_LARGE' },
} as const;

/** null = we do not take such files. */
export async function findKind(file: File): Promise<FileKind | null> {
  const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const start = String.fromCharCode(...bytes);

  if (start.startsWith('\xff\xd8\xff')) return 'photo'; // JPG
  if (start.startsWith('\x89PNG\r\n\x1a\n')) return 'photo';
  if (start.startsWith('RIFF') && start.endsWith('WEBP')) return 'photo';

  if (start.startsWith('\x1a\x45\xdf\xa3')) return 'video'; // WebM
  // MP4 and MOV. HEIC and AVIF photos begin in the same way, but have their own family names.
  const isPhotoFamily = /^ftyp(hei|hev|mif|msf|avi)/.test(start.slice(4));
  if (/^(ftyp|moov|mdat|wide|free)/.test(start.slice(4)) && !isPhotoFamily) return 'video';
  return null;
}
