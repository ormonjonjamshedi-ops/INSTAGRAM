// The test browser cannot draw. This file pretends to: it remembers the size of the picture.
import { vi } from 'vitest';

const starts = { png: '\x89PNG\r\n\x1a\n', jpeg: '\xff\xd8\xff', gif: 'GIF89a', webp: 'RIFF0000WEBP' };

/** A file with the first bytes of its kind. `size` is in bytes. */
export function photo(kind: keyof typeof starts = 'png', size = 100, name = 'me.png'): File {
  const bytes = new Uint8Array(size);
  [...starts[kind]].forEach((letter, i) => { bytes[i] = letter.charCodeAt(0); });
  return new File([bytes], name, { type: 'image/png' });
}

type Options = { width?: number; height?: number; isBroken?: boolean; canWebp?: boolean; bytes?: (quality: number) => number };

export function fakeCanvas({ width = 3000, height = 1500, isBroken = false, canWebp = true, bytes = () => 1000 }: Options = {}) {
  const drawn: string[] = [];
  // The whole picture must be drawn into the small size, not a corner of it.
  const drawImage = (_picture: unknown, x: number, y: number, w: number, h: number) => drawn.push(`draw ${x} ${y} ${w}x${h}`);
  vi.stubGlobal('createImageBitmap', async () => {
    if (isBroken) throw new DOMException('broken', 'InvalidStateError');
    return { width, height, close: () => {} };
  });
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ drawImage, fillRect: () => {} } as never);
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(function (this: HTMLCanvasElement, done, type, quality) {
    const real = type === 'image/webp' && !canWebp ? 'image/png' : type; // Safari gives PNG instead of WebP
    drawn.push(`${this.width}x${this.height} ${real} ${quality}`);
    done(new Blob([new Uint8Array(bytes(quality as number))], { type: real }));
  });
  return drawn;
}
