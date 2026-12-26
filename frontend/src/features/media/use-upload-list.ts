// The files of a new post. They are made small and sent one by one, at once after choosing.
import { useEffect, useRef, useState } from 'react';
import { api, ApiError } from '../../shared/api/client';
import { findKind, limits, type FileKind } from './file-kind';
import { makeSmall } from './make-small';
import { makeVideo } from './make-video';

const SEND_LIMIT = 5 * 60_000; // 15 MB from a slow phone need some minutes

type Media = { id: string; url: string };

export type UploadItem = {
  key: string;
  name: string;
  kind: FileKind;
  previewUrl: string; // the chosen file, it is not on the server yet
  state: 'waiting' | 'preparing' | 'sending' | 'ready' | 'failed';
  progress: number; // from 0 to 1, videos only
  error?: string;
  media?: Media; // only when the state is 'ready'
};

/** What we need for the work but do not show. */
type Job = { file: File; kind: FileKind; previewUrl: string; stop: AbortController; small?: SmallFile };
type SmallFile = { file: Blob; width: number; height: number; durationSec?: number };

/** `onlyPhotos`: a video is refused. `onlyVideos`: a photo is refused. `maxFiles`: the next ones wait for a free place. */
export function useUploadList({ onlyPhotos = false, onlyVideos = false, maxFiles = 10 } = {}) {
  const [items, setItems] = useState<UploadItem[]>([]);
  const [refused, setRefused] = useState<{ name: string; error: string }[]>([]);
  const [isTooMany, setIsTooMany] = useState(false);

  const jobs = useRef(new Map<string, Job>());
  const line = useRef<Pick<Job, 'file' | 'kind'>[]>([]); // good files that wait for a free place
  const lastKey = useRef(0);
  const isOpen = useRef(true);
  // Two queues: every new task starts after the last one.
  const choosing = useRef(Promise.resolve());
  const working = useRef(Promise.resolve());

  // The user leaves the page: stop everything.
  useEffect(() => {
    const all = jobs.current;
    isOpen.current = true;
    return () => {
      isOpen.current = false;
      all.forEach(stopJob);
      all.clear();
    };
  }, []);

  const change = (key: string, changes: Partial<UploadItem>) =>
    setItems((old) => old.map((item) => (item.key === key ? { ...item, ...changes } : item)));

  const refuse = (name: string, error: string) => setRefused((old) => [...old, { name, error }]);

  function add(files: File[]) {
    setRefused([]);
    choosing.current = choosing.current.then(async () => {
      for (const file of files) await check(file);
    });
  }

  async function check(file: File) {
    const kind = await findKind(file).catch(() => null); // the file may be gone already
    if (!isOpen.current) return;
    if (onlyPhotos && kind !== 'photo') return refuse(file.name, 'NOT_PHOTO');
    if (onlyVideos && kind !== 'video') return refuse(file.name, 'NOT_VIDEO');
    if (!kind) return refuse(file.name, 'FILE_TYPE');
    if (file.size > limits[kind].bytes) return refuse(file.name, limits[kind].error);
    line.current.push({ file, kind });
    fillPlaces();
  }

  /** Takes files from the start of the line while there are free places. */
  function fillPlaces() {
    while (line.current.length > 0 && jobs.current.size < maxFiles) {
      const { file, kind } = line.current.shift()!;
      const key = String((lastKey.current += 1));
      const previewUrl = URL.createObjectURL(file);
      jobs.current.set(key, { file, kind, previewUrl, stop: new AbortController() });
      setItems((old) => [...old, { key, name: file.name, kind, previewUrl, state: 'waiting', progress: 0 }]);
      start(key);
    }
    setIsTooMany(line.current.length > 0);
  }

  function start(key: string) {
    working.current = working.current.then(() => work(key));
  }

  async function work(key: string) {
    const job = jobs.current.get(key);
    if (!job) return; // removed while it was waiting
    const { signal } = job.stop;
    try {
      if (!job.small) {
        change(key, { state: 'preparing' });
        job.small = job.kind === 'photo'
          ? await makeSmall(job.file)
          : await makeVideo(job.file, { signal, onProgress: (progress) => change(key, { progress }) });
      }
      if (signal.aborted) return;
      change(key, { state: 'sending' });
      const media = await send(job.small, signal);
      if (signal.aborted) return;
      job.small = undefined; // it is on the server now, free the memory
      change(key, { state: 'ready', media });
    } catch (error) {
      if (signal.aborted) return;
      const code = error instanceof ApiError ? error.code : 'UNKNOWN';
      // The file itself is not good, so sending it again does not help.
      if (error instanceof ApiError && [400, 413, 415].includes(error.status)) {
        drop(key);
        refuse(job.file.name, job.kind === 'video' && code === 'FILE_TOO_LARGE' ? 'VIDEO_FAILED' : code);
        fillPlaces(); // a refused file does not count, the next one takes its place
      } else {
        change(key, { state: 'failed', error: code });
      }
    }
  }

  /** The user does not want this file. */
  function remove(key: string) {
    line.current = [];
    setIsTooMany(false);
    drop(key);
  }

  /** The file is not needed here any more: it has gone further or is cancelled. The next one takes its place. */
  function take(key: string) {
    drop(key);
    fillPlaces();
  }

  function drop(key: string) {
    const job = jobs.current.get(key);
    if (job) stopJob(job);
    jobs.current.delete(key);
    setItems((old) => old.filter((item) => item.key !== key));
  }

  function retry(key: string) {
    change(key, { state: 'waiting', error: undefined });
    start(key);
  }

  return { items, refused, isTooMany, add, remove, take, retry };
}

function stopJob(job: Job) {
  job.stop.abort();
  URL.revokeObjectURL(job.previewUrl);
}

async function send({ file, width, height, durationSec }: SmallFile, signal: AbortSignal): Promise<Media> {
  const length = durationSec === undefined ? '' : `&durationSec=${durationSec}`;
  const path = `/media?width=${width}&height=${height}${length}`;
  const { media } = await api<{ media: Media }>(path, { method: 'POST', body: file, signal, timeLimit: SEND_LIMIT });
  return media;
}
