// The test browser cannot work with videos. This file replaces the library "mediabunny".
// Use it so: vi.mock('mediabunny', async () => (await import('../../test/fake-video')).library);

const normal = {
  width: 1920, height: 1080, seconds: 12.5, bytes: 1000,
  isBroken: false, // the file cannot be opened
  hasPicture: true,
  lostTracks: [] as object[], // tracks that the browser cannot make again
  fails: false, // stops in the middle
  waits: false, // works until it is cancelled
  opens: Promise.resolve(), // the file is opened only after this
};
export const video = { ...normal, made: [] as object[], cancelled: 0, closed: 0 };
export const resetVideo = () => Object.assign(video, normal, { made: [], cancelled: 0, closed: 0 });

/** A file with the first bytes of its kind. */
export function videoFile(name = 'trip.mp4', size = 100): File {
  const starts: Record<string, string> = { mp4: '\0\0\0\x20ftypisom', mov: '\0\0\0\x14ftypqt  ', webm: '\x1a\x45\xdf\xa3' };
  const bytes = new Uint8Array(size);
  [...starts[name.split('.').pop()!]!].forEach((letter, i) => { bytes[i] = letter.charCodeAt(0); });
  return new File([bytes], name);
}

class Input {
  async getPrimaryVideoTrack() {
    await video.opens;
    if (video.isBroken) throw new Error('unknown format');
    return video.hasPicture ? { getDisplayWidth: async () => video.width, getDisplayHeight: async () => video.height } : null;
  }
  computeDuration = async () => video.seconds;
  dispose = () => { video.closed += 1; };
}

class Conversion {
  static init = async (options: { output: { target: { buffer: ArrayBuffer | null } }; video: object; audio: object }) => {
    video.made.push({ video: options.video, audio: options.audio });
    return new Conversion(options.output.target);
  };
  isValid = true;
  discardedTracks = video.lostTracks;
  onProgress?: (part: number) => void;
  private stop = () => {};
  constructor(private target: { buffer: ArrayBuffer | null }) {}
  async execute() {
    this.onProgress?.(0.42);
    if (video.fails) throw new Error('no encoder');
    if (video.waits) await new Promise<void>((_, reject) => { this.stop = () => reject(new Error('cancelled')); });
    this.target.buffer = new ArrayBuffer(video.bytes);
  }
  async cancel() {
    video.cancelled += 1;
    this.stop();
  }
}

export const library = {
  Input, Conversion,
  BlobSource: class {}, Mp4OutputFormat: class {}, MP4: {}, QTFF: {}, WEBM: {},
  BufferTarget: class { buffer: ArrayBuffer | null = null; },
  Output: class { target: unknown; constructor(options: { target: unknown }) { this.target = options.target; } },
  Quality: class { bitrate: unknown; constructor(options: { bitrate: number }) { this.bitrate = options.bitrate; } },
};
