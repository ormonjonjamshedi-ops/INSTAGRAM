import { beforeEach, expect, it, vi } from 'vitest';
import { resetVideo, video, videoFile } from '../../test/fake-video';
import { makeVideo } from './make-video';

vi.mock('mediabunny', async () => (await import('../../test/fake-video')).library);
beforeEach(() => void resetVideo());

const make = (file = videoFile(), signal = new AbortController().signal) => makeVideo(file, { signal, onProgress });
let parts: number[] = [];
const onProgress = (part: number) => parts.push(part);
const MB = 1024 * 1024;

it.each([
  [1920, 1080, 1280, 720],
  [1080, 1920, 720, 1280],
  [3000, 1000, 1280, 426],
  [641, 361, 640, 360], // the encoder wants even numbers
  [1280, 720, 1280, 720],
])('[004-AC6] the video becomes a small MP4: %i x %i', async (width, height, newWidth, newHeight) => {
  Object.assign(video, { width, height });
  parts = [];
  const small = await make();
  expect(small).toMatchObject({ width: newWidth, height: newHeight, durationSec: 12.5 });
  expect(small.file.type).toBe('video/mp4');
  expect(small.file.size).toBe(1000);
  expect(video.made).toMatchObject([{
    video: { codec: 'avc', width: newWidth, height: newHeight, forceTranscode: true, allowTransformationMetadata: false },
    audio: { codec: 'aac', forceTranscode: true },
  }]);
  expect(parts).toEqual([0.42]);
  expect(video.closed).toBe(1);
});

it('[004-AC7] long and heavy videos are refused before the conversion', async () => {
  await expect(make(videoFile('a.mp4', 50 * MB + 1))).rejects.toMatchObject({ code: 'VIDEO_TOO_LARGE' });
  video.seconds = 31;
  await expect(make()).rejects.toMatchObject({ code: 'VIDEO_TOO_LONG' });
  expect(video.made).toEqual([]);
  video.seconds = 30.04; // a phone writes 30 seconds like this
  await make(videoFile('a.mp4', 50 * MB));
  expect(video.made).toHaveLength(1);
});

it.each([
  ['broken', { isBroken: true }],
  ['only sound', { hasPicture: false }],
  ['the sound would be lost', { lostTracks: [{ reason: 'undecodable_source_codec' }] }],
  ['no encoder', { fails: true }],
  ['still too heavy', { bytes: 15 * MB + 1 }],
])('[004-AC8] a video that cannot be made small is refused: %s', async (_name, problem) => {
  Object.assign(video, problem);
  await expect(make()).rejects.toMatchObject({ code: 'VIDEO_FAILED' });
  expect(video.closed).toBe(1);
});

it('[004-AC4] stopping cancels the conversion', async () => {
  video.waits = true;
  const stop = new AbortController();
  const work = make(videoFile(), stop.signal);
  await vi.waitFor(() => expect(video.made).toHaveLength(1));
  stop.abort();
  await expect(work).rejects.toThrow();
  expect(video.cancelled).toBe(1);
});
