// Makes real sound files for the tests. The sound itself is empty, but the length and the type are real.
import {
  BufferTarget, EncodedAudioPacketSource, EncodedPacket, EncodedVideoPacketSource, Mp4OutputFormat, OggOutputFormat, Output, WebMOutputFormat,
} from 'mediabunny';
import request from 'supertest';
import { app, ORIGIN, type TestUser } from './people.js';

const formats = {
  webm: { format: () => new WebMOutputFormat(), codec: 'opus', head: opusHead() },
  ogg: { format: () => new OggOutputFormat(), codec: 'opus', head: opusHead() },
  mp4: { format: () => new Mp4OutputFormat(), codec: 'aac', head: Uint8Array.of(0x11, 0x88) }, // AAC, 48000 Hz, one channel
  mp4Opus: { format: () => new Mp4OutputFormat(), codec: 'opus', head: opusHead() },
} as const;

/** The first bytes that every Opus sound has: one channel, 48000 Hz. */
function opusHead(): Uint8Array {
  const head = Buffer.alloc(19);
  head.write('OpusHead');
  head.writeUInt8(1, 8);
  head.writeUInt8(1, 9);
  head.writeUInt32LE(48000, 12);
  return new Uint8Array(head);
}

export async function sound(kind: keyof typeof formats, seconds: number, hasVideo = false): Promise<Buffer> {
  const { format, codec, head } = formats[kind];
  const output = new Output({ format: format(), target: new BufferTarget() });
  const source = new EncodedAudioPacketSource(codec);
  output.addAudioTrack(source);
  const video = new EncodedVideoPacketSource('vp8');
  if (hasVideo) output.addVideoTrack(video);
  await output.start();
  const step = codec === 'aac' ? 1024 / 48000 : 0.02; // the length of one packet
  const count = Math.round(seconds / step);
  const config = { decoderConfig: { codec: codec === 'aac' ? 'mp4a.40.2' : 'opus', sampleRate: 48000, numberOfChannels: 1, description: head } };
  for (let i = 0; i < count; i += 1) {
    await source.add(new EncodedPacket(Uint8Array.of(0xf8, 0xff, 0xfe), 'key', i * step, step), i === 0 ? config : undefined);
  }
  if (hasVideo) {
    await video.add(new EncodedPacket(new Uint8Array(20), 'key', 0, 1), { decoderConfig: { codec: 'vp8', codedWidth: 16, codedHeight: 16 } });
  }
  await output.finalize();
  return Buffer.from(output.target.buffer!);
}

export const uploadVoice = (user: TestUser, file: Buffer, type = 'audio/webm') =>
  request(app).post('/api/media/voice').set('Origin', ORIGIN).set('Cookie', user.cookie).set('Content-Type', type).send(file);
