// Makes a video small before it goes to the server: always MP4 (H.264 and AAC), so every browser can play it.
import type { ConversionOptions } from 'mediabunny';
import { ApiError } from '../../shared/api/client';
import { limits } from './file-kind';

const MAX_SENT = 15 * 1024 * 1024; // the file for the server
const MAX_SECONDS = 30;
const MAX_SIDE = 1280; // pixels
const PICTURE_BITS = 2_000_000; // per second: 30 seconds are about 8 MB
const SOUND_BITS = 128_000;

export type SmallVideo = { file: Blob; width: number; height: number; durationSec: number };
type Options = { signal: AbortSignal; onProgress: (part: number) => void }; // part: from 0 to 1

/** Stops with VIDEO_TOO_LARGE, VIDEO_TOO_LONG or VIDEO_FAILED when the video is not good. */
export async function makeVideo(file: File, { signal, onProgress }: Options): Promise<SmallVideo> {
  if (file.size > limits.video.bytes) throw new ApiError(413, limits.video.error);

  // The library is big, so it is loaded only when somebody chooses a video.
  const { Input, Output, Conversion, BlobSource, BufferTarget, Mp4OutputFormat, Quality, MP4, QTFF, WEBM } = await import('mediabunny');
  const input = new Input({ source: new BlobSource(file), formats: [MP4, QTFF, WEBM] });
  try {
    const picture = await input.getPrimaryVideoTrack();
    if (!picture) throw new ApiError(415, 'VIDEO_FAILED');

    // Phones write 30.04 for a video of 30 seconds, so we compare whole seconds.
    const durationSec = await input.computeDuration();
    if (Math.round(durationSec) > MAX_SECONDS) throw new ApiError(413, 'VIDEO_TOO_LONG');

    const { width, height } = smallSize(await picture.getDisplayWidth(), await picture.getDisplayHeight());
    const target = new BufferTarget();
    const settings: ConversionOptions = {
      input,
      output: new Output({ format: new Mp4OutputFormat(), target }),
      tracks: 'primary', // one picture and one sound
      video: {
        codec: 'avc', width, height, fit: 'fill', quality: new Quality({ bitrate: PICTURE_BITS }),
        keyFrameInterval: 2, // so moving forward and back is quick
        forceTranscode: true,
        allowTransformationMetadata: false, // turn the picture itself, not only a note about it
      },
      audio: { codec: 'aac', quality: new Quality({ bitrate: SOUND_BITS }), forceTranscode: true },
      tags: {}, // the file of a phone may hold the place where it was made
      showWarnings: false,
    };
    const work = await Conversion.init(settings);
    // A lost track means a video without sound. It is better to say no.
    if (!work.isValid || work.discardedTracks.length > 0) throw new ApiError(415, 'VIDEO_FAILED');

    signal.throwIfAborted();
    signal.addEventListener('abort', () => void work.cancel());
    work.onProgress = onProgress;
    await work.execute();

    const small = new Blob([target.buffer!], { type: 'video/mp4' });
    if (small.size > MAX_SENT) throw new ApiError(413, 'VIDEO_FAILED');
    return { file: small, width, height, durationSec };
  } catch (error) {
    if (error instanceof ApiError || signal.aborted) throw error;
    throw new ApiError(415, 'VIDEO_FAILED'); // a broken file, or the browser cannot do it
  } finally {
    input.dispose();
  }
}

/** Keeps the shape. The encoder wants even numbers. */
function smallSize(width: number, height: number) {
  const scale = Math.min(1, MAX_SIDE / Math.max(width, height));
  const even = (side: number) => Math.max(2, Math.floor((side * scale) / 2) * 2);
  return { width: even(width), height: even(height) };
}
