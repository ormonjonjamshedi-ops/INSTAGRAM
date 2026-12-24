// Makes a photo small before it goes to the server.
import { ApiError } from '../../shared/api/client';

const MB = 1024 * 1024;
const MAX_CHOSEN = 10 * MB; // the file of the user
const MAX_SENT = 3 * MB; // the file for the server
const MAX_SIDE = 1440; // pixels
const QUALITIES = [0.85, 0.7, 0.5, 0.3];

export type SmallPhoto = { file: Blob; width: number; height: number };

/** Stops with FILE_TOO_LARGE, FILE_TYPE or FILE_BROKEN when the file is not good. */
export async function makeSmall(file: File): Promise<SmallPhoto> {
  if (file.size > MAX_CHOSEN) throw new ApiError(413, 'FILE_TOO_LARGE');
  if (!(await isPhoto(file))) throw new ApiError(415, 'FILE_TYPE');

  const picture = await createImageBitmap(file).catch(() => {
    throw new ApiError(415, 'FILE_BROKEN');
  });
  const scale = Math.min(1, MAX_SIDE / Math.max(picture.width, picture.height));
  const width = Math.max(1, Math.round(picture.width * scale));
  const height = Math.max(1, Math.round(picture.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const pen = canvas.getContext('2d')!;
  pen.drawImage(picture, 0, 0, width, height);
  picture.close();

  // Safari cannot make WebP and gives another type. Then we make JPEG.
  for (const type of ['image/webp', 'image/jpeg']) {
    if (type === 'image/jpeg') {
      // JPEG has no empty places: without this they would become black.
      pen.globalCompositeOperation = 'destination-over';
      pen.fillStyle = 'white';
      pen.fillRect(0, 0, width, height);
    }
    for (const quality of QUALITIES) {
      const small = await new Promise<Blob | null>((done) => canvas.toBlob(done, type, quality));
      if (small?.type !== type) break;
      if (small.size <= MAX_SENT) return { file: small, width, height };
    }
  }
  throw new ApiError(413, 'FILE_TOO_LARGE');
}

/** Looks at the first bytes, because the name of a file can lie. The server does the same. */
async function isPhoto(file: File): Promise<boolean> {
  const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const start = String.fromCharCode(...bytes);
  return start.startsWith('\xff\xd8\xff')
    || start.startsWith('\x89PNG\r\n\x1a\n')
    || (start.startsWith('RIFF') && start.endsWith('WEBP'));
}
