import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { fakeCanvas, photo } from '../../test/fake-canvas';
import { noNetwork, refuse, startFakeServer } from '../../test/fake-server';
import { resetVideo, video, videoFile } from '../../test/fake-video';
import { openSite } from '../../test/open-site';

vi.mock('mediabunny', async () => (await import('../../test/fake-video')).library);

let server: ReturnType<typeof startFakeServer>;
beforeEach(() => {
  resetVideo();
  fakeCanvas();
  server = startFakeServer();
  let count = 0;
  server.answers['POST /media'] = () => {
    count += 1;
    return Response.json({ media: { id: `file${count}`, url: `/api/media/file${count}` } }, { status: 201 });
  };
  URL.createObjectURL = () => 'blob:preview';
  URL.revokeObjectURL = vi.fn();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
});

const main = () => within(screen.getByRole('main'));
const named = (name: string) => photo('png', 100, name);
const tiles = () => main().queryAllByRole('listitem').map((tile) => tile.getAttribute('aria-label'));
const tile = (name: string) => within(main().getByRole('listitem', { name }));
const sent = () => server.sent.map(({ what }) => what);
const choose = (...files: File[]) => fireEvent.change(main().getByLabelText('Интихоби файлҳо'), { target: { files } });
/** A video that is too long, but we learn it only after calling the returned function. */
function longVideo() {
  let openVideo = () => {};
  video.seconds = 31;
  video.opens = new Promise((done) => { openVideo = done; });
  return openVideo;
}
async function open() {
  openSite('/create');
  await screen.findByRole('navigation');
}

describe('choosing', () => {
  it('[004-AC1] chosen files keep their order and are sent one by one', async () => {
    const finish: (() => void)[] = [];
    server.answers['POST /media'] = () => new Promise((resolve) => {
      finish.push(() => resolve(Response.json({ media: { id: 'x', url: '/api/media/x' } }, { status: 201 })));
    });
    await open();
    choose(named('one.png'), videoFile('two.mov'));
    await waitFor(() => expect(finish).toHaveLength(1));
    choose(named('three.png'));
    await waitFor(() => expect(tiles()).toEqual(['one.png', 'two.mov', 'three.png']));
    expect(finish).toHaveLength(1); // the second one waits
    finish[0]!();
    await waitFor(() => expect(finish).toHaveLength(2));
    finish[1]!();
    await waitFor(() => expect(finish).toHaveLength(3));
    finish[2]!();
    await waitFor(() => expect(main().getAllByText('Тайёр')).toHaveLength(3));
    expect(sent()).toEqual([
      'POST /media?width=1440&height=720', 'POST /media?width=1280&height=720&durationSec=12.5', 'POST /media?width=1440&height=720',
    ]);
    expect((server.sent[1]!.body as Blob).type).toBe('video/mp4');
  });

  it('[004-AC2] only ten files are taken, wrong files are not counted', async () => {
    await open();
    choose(...Array.from({ length: 7 }, (_, i) => named(`a${i}.png`)));
    await waitFor(() => expect(tiles()).toHaveLength(7));
    choose(photo('gif', 100, 'wrong.gif'), ...Array.from({ length: 5 }, (_, i) => named(`b${i}.png`)));
    await waitFor(() => expect(tiles()).toHaveLength(10));
    expect(tiles().slice(7)).toEqual(['b0.png', 'b1.png', 'b2.png']);
    expect(main().getByText('Танҳо 10 файл мумкин аст, боқимонда гирифта нашуд')).toBeDefined();
    await userEvent.click(main().getByRole('button', { name: 'Гирифтан: a0.png' }));
    expect(tiles()).toHaveLength(9);
    expect(main().queryByText(/Танҳо 10 файл/)).toBeNull();
  });

  it('[004-AC2] a file refused later gives its place to the next one', async () => {
    const openVideo = longVideo();
    await open();
    choose(videoFile('long.mp4'), ...Array.from({ length: 10 }, (_, i) => named(`a${i}.png`)));
    await main().findByText(/Танҳо 10 файл/); // the video still has a place
    openVideo();
    await waitFor(() => expect(main().getAllByText('Тайёр')).toHaveLength(10));
    expect(tiles()).toEqual(Array.from({ length: 10 }, (_, i) => `a${i}.png`));
    expect(main().getByText('long.mp4: Видео аз 30 сония дароз аст')).toBeDefined();
    expect(main().queryByText(/Танҳо 10 файл/)).toBeNull(); // nothing is lost
  });

  it('[004-AC2] the message stays while some files are still not taken', async () => {
    const openVideo = longVideo();
    await open();
    choose(videoFile('long.mp4'), ...Array.from({ length: 12 }, (_, i) => named(`a${i}.png`)));
    await main().findByText(/Танҳо 10 файл/); // the video still has a place
    openVideo();
    await waitFor(() => expect(main().getAllByText('Тайёр')).toHaveLength(10));
    expect(tiles()).toHaveLength(10);
    expect(main().getByText(/Танҳо 10 файл/)).toBeDefined();
  });

  it('[004-AC2] files of the first selection stand before the second one', async () => {
    const openVideo = longVideo();
    await open();
    choose(videoFile('long.mp4'), ...Array.from({ length: 10 }, (_, i) => named(`a${i}.png`)));
    await main().findByText(/Танҳо 10 файл/);
    choose(photo('gif', 100, 'wrong.gif'), named('b.png'));
    await main().findByText(/wrong.gif/);
    openVideo();
    await waitFor(() => expect(main().getAllByText('Тайёр')).toHaveLength(10));
    expect(tiles()).toEqual(Array.from({ length: 10 }, (_, i) => `a${i}.png`));
    expect(main().getByText(/Танҳо 10 файл/)).toBeDefined(); // b.png was not taken
  });

  it('[004-AC2] a place that is free while we still read the files goes to the first of them', async () => {
    const openVideo = longVideo();
    const slow = named('slow.png');
    let read = () => {};
    slow.slice = () => ({ arrayBuffer: () => new Promise((done) => { read = () => done(new TextEncoder().encode('GIF89a').buffer); }) }) as never;
    const late = named('late.png');
    await open();
    choose(videoFile('long.mp4'), ...Array.from({ length: 11 }, (_, i) => named(`a${i}.png`)), slow, late);
    await waitFor(() => expect(tiles()).toHaveLength(10));
    await new Promise((done) => setTimeout(done, 50));
    openVideo();
    await main().findByText(/long.mp4: /);
    read();
    await waitFor(() => expect(main().getAllByText('Тайёр')).toHaveLength(10));
    await main().findByText(/slow.png: /);
    expect(tiles()).toEqual(Array.from({ length: 10 }, (_, i) => `a${i}.png`));
  });

  it('[004-AC4] a removed file stops', async () => {
    video.waits = true;
    await open();
    choose(videoFile('trip.mp4'), named('next.png'));
    await waitFor(() => expect(tile('trip.mp4').getByText('Омода мешавад: 42%')).toBeDefined());
    await userEvent.click(main().getByRole('button', { name: 'Гирифтан: trip.mp4' }));
    expect(video.cancelled).toBe(1);
    await waitFor(() => expect(tile('next.png').getByText('Тайёр')).toBeDefined());
    expect(tiles()).toEqual(['next.png']);
    expect(sent()).toHaveLength(1); // the video was not sent
  });

  it('[004-AC4] removing a file stops its sending, leaving the page stops all', async () => {
    const signals: AbortSignal[] = [];
    const usual = fetch;
    vi.stubGlobal('fetch', (url: string, init: RequestInit = {}) => {
      if (!url.startsWith('/api/media')) return usual(url, init);
      signals.push(init.signal!);
      return new Promise((_, reject) => init.signal!.addEventListener('abort', () => reject(new DOMException('stop', 'AbortError'))));
    });
    await open();
    choose(named('one.png'), named('two.png'));
    await waitFor(() => expect(signals).toHaveLength(1));
    await userEvent.click(main().getByRole('button', { name: 'Гирифтан: one.png' }));
    expect(signals[0]!.aborted).toBe(true);
    await waitFor(() => expect(signals).toHaveLength(2));
    cleanup();
    expect(signals[1]!.aborted).toBe(true);
  });
});

describe('problems', () => {
  it.each([['no connection', noNetwork], ['error of the server', () => refuse(500, 'INTERNAL_ERROR')]])(
    '[004-AC5] a failed file can be sent again without a new conversion: %s', async (_name, answer) => {
      const good = server.answers['POST /media']!;
      server.answers['POST /media'] = answer;
      await open();
      choose(videoFile('trip.mp4'));
      const again = await main().findByRole('button', { name: 'Аз нав: trip.mp4' });
      server.answers['POST /media'] = good;
      choose(named('other.png'));
      await waitFor(() => expect(tile('other.png').getByText('Тайёр')).toBeDefined());
      await userEvent.click(again);
      await waitFor(() => expect(tile('trip.mp4').getByText('Тайёр')).toBeDefined());
      expect(video.made).toHaveLength(1);
      expect(tiles()).toEqual(['trip.mp4', 'other.png']);
    });

  it('[004-AC5] the server refuses the file: the reason is shown, there is no "again"', async () => {
    server.answers['POST /media'] = () => refuse(413, 'FILE_TOO_LARGE');
    await open();
    choose(named('one.png'));
    expect(await main().findByText('one.png: Сурат хеле калон аст (то 10 МБ)')).toBeDefined();
    expect(main().queryByRole('button', { name: /Аз нав/ })).toBeNull();
    expect(tiles()).toEqual([]);
  });

  it('[004-AC10] a photo is made small like the photo of the profile', async () => {
    const drawn = fakeCanvas({ width: 1000, height: 4000 });
    await open();
    choose(photo('jpeg', 100, 'tall.jpg'));
    await waitFor(() => expect(sent()).toEqual(['POST /media?width=360&height=1440']));
    expect(drawn).toEqual(['draw 0 0 360x1440', '360x1440 image/webp 0.85']);
  });

  it('[004-AC11] a wrong file is named with the reason, the others stay', async () => {
    await open();
    choose(
      new File(['hello, this is a text'], 'text.jpg'), photo('png', 10 * 1024 * 1024 + 1, 'heavy.png'), videoFile('huge.mp4', 50 * 1024 * 1024 + 1), named('good.png'),
    );
    await waitFor(() => expect(tile('good.png').getByText('Тайёр')).toBeDefined());
    const alert = main().getByRole('alert').textContent;
    expect(alert).toContain('text.jpg: Танҳо JPG, PNG, WebP, MP4, WebM ё MOV');
    expect(alert).toContain('heavy.png: Сурат хеле калон аст (то 10 МБ)');
    expect(alert).toContain('huge.mp4: Видео хеле калон аст (то 50 МБ)');
    expect(tiles()).toEqual(['good.png']);
  });

  it('[004-AC11] a broken photo and a long video leave the list', async () => {
    fakeCanvas({ isBroken: true });
    video.seconds = 31;
    await open();
    choose(named('broken.png'), videoFile('long.webm'));
    expect(await main().findByText('broken.png: Файл вайрон аст')).toBeDefined();
    expect(await main().findByText('long.webm: Видео аз 30 сония дароз аст')).toBeDefined();
    expect(tiles()).toEqual([]);
    expect(sent()).toEqual([]);
  });
});

it('[004-AC8] a video that cannot be made small is refused, the original is not sent', async () => {
  video.fails = true;
  await open();
  choose(videoFile('trip.mp4'));
  expect(await main().findByText('trip.mp4: Ин видеоро омода карда нашуд. Видеои дигарро интихоб кунед')).toBeDefined();
  expect(tiles()).toEqual([]);
  expect(sent()).toEqual([]);
});

describe('screen', () => {
  it('[004-AC3] every file shows its state', async () => {
    let finish = () => {};
    server.answers['POST /media'] = () => new Promise((resolve) => {
      finish = () => resolve(Response.json({ media: { id: 'x', url: '/api/media/x' } }, { status: 201 }));
    });
    await open();
    choose(named('one.png'), named('two.png'));
    await waitFor(() => expect(tile('one.png').getByRole('status').textContent).toBe('Бор мешавад'));
    expect(tile('two.png').getByRole('status').textContent).toBe('Дар навбат');
    server.answers['POST /media'] = noNetwork;
    finish();
    await waitFor(() => expect(tile('one.png').getByRole('status').textContent).toBe('Тайёр'));
    await waitFor(() => expect(tile('two.png').getByRole('status').textContent).toBe('Сервер ҷавоб намедиҳад'));
  });

  it('[004-AC9] a ready video has a player', async () => {
    await open();
    choose(videoFile('trip.mp4'));
    await waitFor(() => expect(main().getByLabelText('Видео: trip.mp4')).toBeDefined());
    const player = main().getByLabelText<HTMLVideoElement>('Видео: trip.mp4');
    expect(player.getAttribute('src')).toBe('/api/media/file1');
    expect(player.controls).toBe(true);
    expect(player.playsInline ?? player.hasAttribute('playsinline')).toBe(true);
  });

  it.each([
    ['ru', 'Выбрать файлы', 'Можно только 10 файлов, остальные не добавлены', 'Только JPG, PNG, WebP, MP4, WebM или MOV', 'Готово'],
    ['en', 'Choose files', 'Only 10 files are allowed, the rest were not added', 'Only JPG, PNG, WebP, MP4, WebM or MOV', 'Ready'],
  ])('[004-AC17] the screen in %s', async (language, button, tooMany, wrong, ready) => {
    localStorage.setItem('lahza.lang', language);
    await open();
    fireEvent.change(main().getByLabelText(button), { target: { files: [photo('gif', 100, 'a.gif'), ...Array.from({ length: 11 }, (_, i) => named(`${i}.png`))] } });
    expect(await main().findByText(tooMany)).toBeDefined();
    expect(main().getByText(`a.gif: ${wrong}`)).toBeDefined();
    await waitFor(() => expect(main().getAllByText(ready)).toHaveLength(10));
    expect(screen.getByRole('main').textContent).not.toMatch(language === 'ru' ? /[ӣӯҳҷқғ]/i : /[а-яёӣӯҳҷқғ]/i);
  });
});
