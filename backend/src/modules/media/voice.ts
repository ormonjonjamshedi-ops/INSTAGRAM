// Voice messages. The server reads the type and the length from the file itself: the browser could lie.
import { BufferSource, Input, MP4, OGG, WEBM, type InputFormat } from 'mediabunny';
import { AppError } from '../../core/errors.js';

export const MAX_VOICE_BYTES = 3 * 1024 * 1024;
const MAX_SECONDS = 60;

const kinds: { format: InputFormat; codec: string; mimeType: string }[] = [
  { format: WEBM, codec: 'opus', mimeType: 'audio/webm' },
  { format: OGG, codec: 'opus', mimeType: 'audio/ogg' },
  { format: MP4, codec: 'aac', mimeType: 'audio/mp4' },
];

export async function readVoice(data: Uint8Array<ArrayBuffer>): Promise<{ mimeType: string; durationSec: number }> {
  const voice = await look(data);
  if (!voice) throw new AppError(415, 'FILE_TYPE');
  // A recorder stops a little after 60 seconds, so we compare whole seconds, like in a video.
  if (Math.round(voice.durationSec) > MAX_SECONDS) throw new AppError(400, 'TOO_LONG');
  return voice;
}

/** null = it is not a voice that we know. */
async function look(data: Uint8Array<ArrayBuffer>) {
  const input = new Input({ source: new BufferSource(data), formats: kinds.map((kind) => kind.format) });
  try {
    const format = await input.getFormat();
    const [track, ...others] = await input.getTracks();
    if (!track?.isAudioTrack() || others.length > 0) return null;
    const codec = await track.getCodec();
    const kind = kinds.find((known) => known.format === format && known.codec === codec);
    const durationSec = await track.computeDuration();
    return kind && durationSec > 0 ? { mimeType: kind.mimeType, durationSec } : null;
  } catch {
    return null; // a broken file or something else
  } finally {
    input.dispose();
  }
}
