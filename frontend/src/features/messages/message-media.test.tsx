// Photos, videos, voice messages and posts inside a chat.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { fakeCanvas, photo } from '../../test/fake-canvas';
import { recorder, stubPlayers, stubRecorder } from '../../test/fake-recorder';
import { fakeDialog } from '../../test/fake-dialog';
import { noNetwork, refuse, startFakeServer } from '../../test/fake-server';
import { resetVideo, video, videoFile } from '../../test/fake-video';
import { chatOf, listOf, messageOf, stubScroll } from '../../test/messages';
import { openSite } from '../../test/open-site';
import type { Conversation, Message } from './api';

vi.mock('mediabunny', async () => (await import('../../test/fake-video')).library);

let server: ReturnType<typeof startFakeServer>;
beforeEach(() => {
  server = startFakeServer();
  stubScroll();
  stubRecorder();
  stubPlayers();
  resetVideo();
  fakeCanvas();
  let count = 0;
  const upload = () => Response.json({ media: { id: `file${(count += 1)}`, url: `/api/media/file${count}` } }, { status: 201 });
  server.answers['POST /media'] = upload;
  server.answers['POST /media/voice'] = upload;
  server.answers['POST /conversations/c1/messages'] = () => {
    const { id, mediaId } = server.sent.at(-1)!.body as { id: string; mediaId?: string };
    const message = messageOf(id, { isMine: true, ...(mediaId && { kind: 'FILE', text: null, file: fileOf({ id: mediaId }) }) });
    server.answers['GET /conversations/c1/messages'] = listOf([message]);
    return Response.json({ message }, { status: 201 });
  };
  URL.createObjectURL = () => 'blob:preview';
  URL.revokeObjectURL = vi.fn();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const fileOf = (changes: Partial<NonNullable<Message['file']>> = {}) =>
  ({ id: 'a', kind: 'IMAGE' as const, url: '/api/media/a', width: 100, height: 80, durationSec: null, ...changes });
const withFile = (id: string, changes: Partial<NonNullable<Message['file']>>) => messageOf(id, { kind: 'FILE', text: null, file: fileOf(changes) });
const voice = (id: string, durationSec = 65) => withFile(id, { id, kind: 'AUDIO', url: `/api/media/${id}`, durationSec });

const chat = () => within(screen.getByRole('region', { name: 'Сӯҳбат' }));
const button = (name: string) => chat().queryByRole<HTMLButtonElement>('button', { name });
const press = async (name: string) => userEvent.click(await chat().findByRole('button', { name }));
const choose = (...files: File[]) => fireEvent.change(chat().getByLabelText('Сурат ё видео'), { target: { files } });
const bodies = () => server.sent.filter(({ what }) => what === 'POST /conversations/c1/messages').map(({ body }) => body);
const uploads = () => server.sent.filter(({ what }) => what.startsWith('POST /media')).map(({ what }) => what);

async function openChat(messages: Message[] = [], changes: Partial<Conversation> = {}) {
  server.answers['GET /conversations/c1'] = () => Response.json({ conversation: chatOf(changes) });
  server.answers['GET /conversations/c1/messages'] = listOf(messages);
  openSite('/messages/c1');
  await screen.findByRole('region', { name: 'Сӯҳбат' });
  await chat().findByLabelText('Паём нависед');
  if (messages.length > 0) await chat().findAllByRole('listitem');
}

describe('photos and videos', () => {
  it('[013-AC9] [033-AC11] chosen files go after one press, one after another, and the text stays in the field', async () => {
    await openChat();
    await userEvent.type(chat().getByLabelText('Паём нависед'), 'look');
    choose(photo('png', 100, 'one.png'), videoFile('two.mov'));
    await press('Фиристодан (2)');
    await waitFor(() => expect(bodies()).toHaveLength(2));
    expect(uploads()).toEqual(['POST /media?width=1440&height=720', 'POST /media?width=1280&height=720&durationSec=12.5']);
    const id = expect.any(String);
    expect(bodies()).toEqual([{ id, mediaId: 'file1' }, { id, mediaId: 'file2' }]);
    expect(chat().getByLabelText<HTMLTextAreaElement>('Паём нависед').value).toBe('look');
    await waitFor(() => expect(chat().queryByRole('listitem', { name: 'two.mov' })).toBeNull());
  });

  it('[029-AC2] more than ten files all go', async () => {
    await openChat();
    choose(...Array.from({ length: 12 }, (_, i) => photo('png', 100, `${i}.png`)));
    await press('Фиристодан (12)');
    await waitFor(() => expect(bodies()).toHaveLength(12));
    expect(chat().queryByRole('alert')).toBeNull();
  });

  it('[029-AC2] [033-AC11] shows the progress in the chat after the press and can be cancelled', async () => {
    video.waits = true;
    await openChat();
    choose(videoFile('two.mp4'));
    await press('Фиристодан (1)');
    expect(await chat().findByText('Омода мешавад: 42%')).toBeDefined();
    expect(within(chat().getByRole('listitem', { name: 'two.mp4' })).getByRole('status')).toBeDefined();
    await press('Гирифтан: two.mp4');
    expect(chat().queryByRole('listitem', { name: 'two.mp4' })).toBeNull();
    expect(bodies()).toEqual([]);
  });

  it('[029-AC3] a wrong file gets its reason, a file that did not load has "again"', async () => {
    await openChat();
    choose(photo('gif', 100, 'wrong.gif'));
    expect((await chat().findByRole('alert')).textContent).toBe('wrong.gif: Танҳо JPG, PNG, WebP, MP4, WebM ё MOV');
    const upload = server.answers['POST /media']!;
    server.answers['POST /media'] = noNetwork;
    choose(photo('png', 100, 'one.png'));
    await press('Фиристодан (1)');
    const again = await chat().findByRole('button', { name: 'Аз нав: one.png' });
    expect(chat().getByText('Сервер ҷавоб намедиҳад')).toBeDefined();
    expect(chat().queryByText(/wrong.gif/)).toBeNull();
    server.answers['POST /media'] = upload;
    await userEvent.click(again);
    await waitFor(() => expect(bodies()).toHaveLength(1));
  });

  it('[029-AC3] a file whose loading has not ended is not sent after I leave the chat', async () => {
    let answer = (_response: Response) => {};
    server.answers['POST /media'] = () => new Promise((resolve) => { answer = resolve; });
    await openChat();
    choose(photo());
    await press('Фиристодан (1)');
    await waitFor(() => expect(uploads()).toHaveLength(1));
    cleanup();
    await act(async () => answer(Response.json({ media: { id: 'late', url: '/api/media/late' } }, { status: 201 })));
    expect(bodies()).toEqual([]);
  });

  it('[013-AC9] [013-AC8] a file message that was not sent stays with its picture and "again"', async () => {
    const accept = server.answers['POST /conversations/c1/messages']!;
    server.answers['POST /conversations/c1/messages'] = noNetwork;
    await openChat();
    choose(photo());
    await press('Фиристодан (1)');
    await chat().findByText('Сервер ҷавоб надод');
    expect(chat().getByRole('img', { name: 'Сурат' }).getAttribute('src')).toBe('/api/media/file1');
    server.answers['POST /conversations/c1/messages'] = accept;
    await press('Аз нав');
    await waitFor(() => expect(chat().queryByText('Сервер ҷавоб надод')).toBeNull());
    expect(bodies()[0]).toEqual(bodies()[1]);
  });

  it('[013-AC9] a photo and a video are shown', async () => {
    await openChat([withFile('2', { kind: 'VIDEO', url: '/api/media/v' }), withFile('1', {})]);
    expect(chat().getByRole('img', { name: 'Сурат' }).getAttribute('src')).toBe('/api/media/a');
    const player = chat().getByLabelText<HTMLVideoElement>('Видео');
    expect([player.getAttribute('src'), player.controls]).toEqual(['/api/media/v', true]);
  });

  it('[013-AC3] the list names a file and a post', async () => {
    const rows = [['c1', withFile('1', {})], ['c2', voice('2')], ['c3', messageOf('3', { kind: 'POST', text: null, isMine: true })]] as const;
    server.answers['GET /conversations'] = listOf(rows.map(([id, last]) => chatOf({ id, last })));
    openSite('/messages');
    const list = within(await screen.findByRole('region', { name: 'Рӯйхати сӯҳбатҳо' }));
    expect(await list.findByText('Сурат')).toBeDefined();
    expect(list.getByText('Паёми овозӣ')).toBeDefined();
    expect(list.getByText('Шумо: Пост')).toBeDefined();
  });
});

describe('a post in a message', () => {
  const post = {
    id: '7', author: { id: '3', username: 'vera', fullName: 'Vera', avatarUrl: null }, caption: 'Субҳ', cover: { kind: 'IMAGE' as const, url: '/api/media/p' }, isReel: false,
  };

  it('[013-AC14] the short look leads to the post', async () => {
    await openChat([messageOf('1', { kind: 'POST', text: null, post })]);
    const link = chat().getByRole('link', { name: /vera/ });
    expect(link.getAttribute('href')).toBe('/p/7');
    expect(link.querySelector('img[src="/api/media/p"]')).not.toBeNull();
    expect(within(link).getByText('Субҳ')).toBeDefined();
  });

  it('[015-AC34] a reel is a high picture that leads to its own screen', async () => {
    const reel = { ...post, cover: { kind: 'VIDEO' as const, url: '/api/media/v' }, isReel: true };
    await openChat([messageOf('1', { kind: 'POST', text: null, post: reel })]);
    const link = chat().getByRole('link', { name: 'Reel-и vera' });
    expect(link.getAttribute('href')).toBe('/reels/7');
    expect(link.querySelector('video')?.getAttribute('src')).toContain('/api/media/v');
    expect(within(link).getByText('Субҳ')).toBeDefined();
  });

  it('[013-AC14] a hidden and a deleted post have the same words and no link', async () => {
    await openChat([messageOf('1', { kind: 'POST', text: null, post: null })]);
    const [message] = chat().getAllByRole('listitem') as [HTMLElement];
    expect(within(message).getByText('Пост дастрас нест')).toBeDefined();
    expect(within(message).queryByRole('link')).toBeNull();
  });
});

describe('a story in a message', () => {
  const story = {
    id: 's', author: { id: '2', username: 'bobur', fullName: 'Bobur', avatarUrl: null }, createdAt: '2026-12-25T10:00:00.000Z',
    media: { id: 'f', kind: 'IMAGE' as const, url: '/api/media/f', width: 9, height: 16 }, isSeen: true, isLiked: false, viewCount: null,
  };

  it('[012-AC32] shows the story and the text, a press opens the story', async () => {
    fakeDialog();
    await openChat([messageOf('1', { kind: 'STORY', text: 'зебо', story })]);
    expect(chat().getByText('зебо')).toBeDefined();
    await press('Story-и bobur');
    expect(within(screen.getByRole('dialog')).getByRole('img', { name: /bobur/ }).getAttribute('src')).toBe('/api/media/f');
  });

  it('[012-AC33] an old, a hidden and a deleted story leave only the text', async () => {
    await openChat([messageOf('1', { kind: 'STORY', text: 'зебо', story: null })]);
    expect(chat().getByText('Story дигар дастрас нест')).toBeDefined();
    expect(chat().getByText('зебо')).toBeDefined();
    expect(button('Story-и bobur')).toBeNull();
  });
});

describe('recording a voice', () => {
  const wait = (seconds: number) => act(() => vi.advanceTimersByTimeAsync(seconds * 1000));

  it('[013-AC10] shows the time, can be heard before sending, then goes as a message', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await openChat();
    await press('Сабти овоз');
    await chat().findByText('0:00');
    expect(recorder.openMicrophones).toBe(1);
    await wait(12);
    expect(chat().getByText('0:12')).toBeDefined();
    await press('Қатъ кардан');
    expect(await chat().findByRole('button', { name: 'Пахш кардан' })).toBeDefined();
    expect(recorder.openMicrophones).toBe(0); // the browser does not listen any more
    expect(uploads()).toEqual([]);
    await press('Фиристодан');
    await waitFor(() => expect(bodies()).toEqual([{ id: expect.any(String), mediaId: 'file1' }]));
    expect(uploads()).toEqual(['POST /media/voice']);
    expect((server.sent[0]!.body as Blob).type).toBe('audio/mp4');
    expect(await chat().findByLabelText('Паём нависед')).toBeDefined();
  });

  it('[013-AC10] stops by itself after 60 seconds', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await openChat();
    await press('Сабти овоз');
    await chat().findByText('0:00');
    await wait(59);
    expect(button('Қатъ кардан')).not.toBeNull();
    await wait(1.1);
    expect(button('Қатъ кардан')).toBeNull();
    expect(chat().getByText('1:00')).toBeDefined();
    expect(recorder.openMicrophones).toBe(0);
  });

  it.each([['while recording', false], ['after it', true]])('[013-AC10] can be cancelled %s', async (_when, isStopped) => {
    await openChat();
    await press('Сабти овоз');
    if (isStopped) await press('Қатъ кардан');
    await press('Сабтро бекор кардан');
    expect(await chat().findByLabelText('Паём нависед')).toBeDefined();
    expect(recorder.openMicrophones).toBe(0);
    expect(server.sent).toEqual([]);
  });

  it('[013-AC10] cancelled while it is on its way: it is not sent', async () => {
    let answer = (_response: Response) => {};
    server.answers['POST /media/voice'] = () => new Promise((resolve) => { answer = resolve; });
    await openChat();
    await press('Сабти овоз');
    await press('Қатъ кардан');
    await press('Фиристодан');
    await press('Сабтро бекор кардан');
    await press('Сабти овоз'); // the next voice must stay
    await act(async () => answer(Response.json({ media: { id: 'late', url: '/api/media/late' } }, { status: 201 })));
    expect(await chat().findByRole('button', { name: 'Қатъ кардан' })).toBeDefined();
    expect(bodies()).toEqual([]);
  });

  it('[013-AC10] a voice that did not load stays, "send" tries again', async () => {
    const upload = server.answers['POST /media/voice']!;
    server.answers['POST /media/voice'] = noNetwork;
    await openChat();
    await press('Сабти овоз');
    await press('Қатъ кардан');
    await press('Фиристодан');
    expect((await chat().findByRole('alert')).textContent).toBe('Овоз фиристода нашуд. Аз нав кӯшиш кунед.');
    server.answers['POST /media/voice'] = upload;
    await press('Фиристодан');
    await waitFor(() => expect(bodies()).toHaveLength(1));
  });

  it('[013-AC35] a voice that the server refuses has a reason', async () => {
    server.answers['POST /media/voice'] = () => refuse(400, 'TOO_LONG');
    await openChat();
    await press('Сабти овоз');
    await press('Қатъ кардан');
    await press('Фиристодан');
    expect((await chat().findByRole('alert')).textContent).toBe('Сервер ин овозро қабул накард. Аз нав сабт кунед.');
  });

  it('[013-AC10] takes MP4 when the browser can, otherwise WebM', async () => {
    recorder.types = ['audio/webm;codecs=opus'];
    await openChat();
    await press('Сабти овоз');
    await waitFor(() => expect(recorder.usedType).toBe('audio/webm;codecs=opus'));
  });

  it('[029-AC4] shows how loud the sound is while recording', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    recorder.loudness = 0.25;
    await openChat();
    await press('Сабти овоз');
    await wait(1);
    const meter = await chat().findByRole('meter', { name: 'Баландии садо' });
    expect(meter.getAttribute('aria-valuenow')).toBe('50');
    recorder.loudness = 0;
    await wait(1);
    expect(meter.getAttribute('aria-valuenow')).toBe('0');
    await press('Қатъ кардан');
    expect(chat().queryByRole('alert')).toBeNull(); // there was a sound before
    expect(button('Фиристодан')!.disabled).toBe(false);
    expect(recorder.openContexts).toBe(0);
  });

  it('[029-AC5] a voice without any sound says so and is not sent', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    recorder.loudness = 0;
    await openChat();
    await press('Сабти овоз');
    await wait(2);
    await press('Қатъ кардан');
    expect((await chat().findByRole('alert')).textContent).toContain('Микрофон садо намедиҳад');
    expect(button('Фиристодан')!.disabled).toBe(true);
    await press('Сабтро бекор кардан');
    expect(await chat().findByLabelText('Паём нависед')).toBeDefined();
  });

  it('[029-AC5] a browser that cannot measure the sound still sends', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    recorder.loudness = null;
    await openChat();
    await press('Сабти овоз');
    await wait(1);
    expect(chat().queryByRole('meter')).toBeNull();
    await press('Қатъ кардан');
    await press('Фиристодан');
    await waitFor(() => expect(bodies()).toHaveLength(1));
  });

  it('[013-AC11] leaving the chat turns the microphone off', async () => {
    await openChat();
    await press('Сабти овоз');
    await chat().findByRole('button', { name: 'Қатъ кардан' });
    cleanup();
    expect(recorder.openMicrophones).toBe(0);
  });

  it.each([
    ['NotAllowedError', 'Ба микрофон иҷозат нест'],
    ['NotFoundError', 'Микрофон ёфт нашуд'],
    ['NotReadableError', 'Овозро сабт карда нашуд'],
  ])('[013-AC11] %s: the reason is shown, a text and a file still go', async (error, reason) => {
    recorder.error = error;
    await openChat();
    await press('Сабти овоз');
    expect((await chat().findByRole('alert')).textContent).toContain(reason);
    await userEvent.type(chat().getByLabelText('Паём нависед'), 'text only{Enter}');
    await waitFor(() => expect(bodies()).toHaveLength(1));
    choose(photo());
    await press('Фиристодан (1)');
    await waitFor(() => expect(bodies()).toHaveLength(2));
  });

  it('[013-AC11] an old browser says that it cannot record', async () => {
    vi.stubGlobal('MediaRecorder', undefined);
    await openChat();
    await press('Сабти овоз');
    expect((await chat().findByRole('alert')).textContent).toContain('Ин браузер овозро сабт карда наметавонад');
  });
});

describe('playing a voice', () => {
  const player = (id: string) => document.querySelector<HTMLAudioElement>(`audio[src="/api/media/${id}"]`)!;
  const row = (i: number) => within(chat().getAllByRole('listitem')[i]!);

  it('[013-AC12] play, progress, pause and the length', async () => {
    await openChat([voice('v')]);
    expect(row(0).getByText('1:05')).toBeDefined();
    await userEvent.click(row(0).getByRole('button', { name: 'Пахш кардан' }));
    expect(row(0).getByRole('button', { name: 'Таваққуф' })).toBeDefined();
    player('v').currentTime = 13;
    fireEvent.timeUpdate(player('v'));
    expect(row(0).getByText('0:13')).toBeDefined();
    expect(row(0).getByRole('progressbar').getAttribute('aria-valuenow')).toBe('20');
    await userEvent.click(row(0).getByRole('button', { name: 'Таваққуф' }));
    expect(row(0).getByRole('button', { name: 'Пахш кардан' })).toBeDefined();
    fireEvent.ended(player('v'));
    expect(row(0).getByText('1:05')).toBeDefined();
  });

  it('[013-AC12] only one voice plays at a time', async () => {
    await openChat([voice('b'), voice('a')]);
    await userEvent.click(row(0).getByRole('button', { name: 'Пахш кардан' }));
    await userEvent.click(row(1).getByRole('button', { name: 'Пахш кардан' }));
    expect(row(0).getByRole('button', { name: 'Пахш кардан' })).toBeDefined();
    expect(row(1).getByRole('button', { name: 'Таваққуф' })).toBeDefined();
  });

  it('[013-AC12] a voice that this browser cannot play says so', async () => {
    vi.mocked(HTMLMediaElement.prototype.play).mockRejectedValue(new DOMException('no', 'NotSupportedError'));
    await openChat([voice('v')]);
    await userEvent.click(row(0).getByRole('button', { name: 'Пахш кардан' }));
    expect(await row(0).findByText('Ин овозро пахш карда нашуд')).toBeDefined();
  });
});
