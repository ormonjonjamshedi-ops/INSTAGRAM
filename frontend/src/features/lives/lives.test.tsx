import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { refuse, startFakeServer } from '../../test/fake-server';
import { FakeRoom, fakeCamera } from '../../test/fake-live-room';
import { openSite } from '../../test/open-site';

vi.mock('livekit-client', async () => (await import('../../test/fake-live-room')).library);

const author = { id: '2', username: 'bobur', fullName: 'Bobur', avatarUrl: null };
const mine = { id: 'live1', author: { ...author, id: '1', username: 'anna' }, isMine: true };
const entrance = { url: 'wss://video.example', token: 'token' };

let server: ReturnType<typeof startFakeServer>;
let camera: ReturnType<typeof fakeCamera>;
beforeEach(() => {
  FakeRoom.rooms = [];
  FakeRoom.problem = null;
  camera = fakeCamera();
  server = startFakeServer();
  server.answers['POST /lives'] = () => Response.json({ live: mine, ...entrance }, { status: 201 });
  server.answers['DELETE /lives/live1'] = () => new Response(null, { status: 204 });
  server.answers['GET /lives/live1'] = () => Response.json({ live: { id: 'live1', author, isMine: false } });
  server.answers['POST /lives/live1/viewers'] = () => Response.json(entrance, { status: 201 });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(navigator, 'mediaDevices');
  localStorage.clear();
});

const user = userEvent.setup();
const button = (name: string) => screen.findByRole('button', { name });
const sent = () => server.sent.map(({ what }) => what);
const press = async (name: string) => {
  const found = await button(name);
  await waitFor(() => expect(found.hasAttribute('disabled')).toBe(false));
  await user.click(found);
};
const watchLive = async () => {
  openSite('/live/live1');
  const video = await screen.findByLabelText('Пахши зиндаи bobur');
  await waitFor(() => expect(FakeRoom.rooms.at(-1)?.listeners.has('disconnected')).toBe(true));
  fireEvent.playing(video);
  await screen.findByText('LIVE');
  return FakeRoom.rooms.at(-1)!;
};
const comment = (id: string, text: string) => ({ kind: 'comment', id, author, text });
const goLive = async () => {
  openSite('/live');
  await press('Сар кардан');
  await screen.findByText('LIVE');
};

it('[018-AC1] nothing is sent before "start"', async () => {
  openSite('/live');
  const start = await button('Сар кардан');
  await waitFor(() => expect(start.hasAttribute('disabled')).toBe(false));
  expect((screen.getByLabelText('Тасвири ман') as HTMLVideoElement).srcObject).toBeTruthy(); // себя уже видно
  expect(sent()).toEqual([]);
  expect(FakeRoom.rooms).toHaveLength(0);

  await user.click(start);
  await screen.findByText('LIVE');
  expect(sent()).toEqual(['POST /lives']);
  expect(FakeRoom.rooms[0]!.connected).toEqual(['wss://video.example', 'token']);
  expect(FakeRoom.rooms[0]!.published).toEqual(['camera', 'microphone']);
});

it('[018-AC1] without the camera there is a clear text and nothing can be started', async () => {
  camera.error = new DOMException('', 'NotAllowedError');
  openSite('/live');
  expect((await screen.findByRole('alert')).textContent).toContain('Камера ё микрофон иҷозат надорад');
  expect((await button('Сар кардан')).hasAttribute('disabled')).toBe(true);
  camera.error = null;
  await press('Аз нав');
  await press('Сар кардан');
  await screen.findByText('LIVE');
});

it('[018-AC3] "end" closes the broadcast and [018-AC5] turns the camera off', async () => {
  await goLive();
  expect(camera.tracks[0]!.stop).not.toHaveBeenCalled();
  await press('Тамом');
  await screen.findByText('Пахш тамом шуд');
  expect(sent()).toEqual(['POST /lives', 'DELETE /lives/live1']);
  expect(FakeRoom.rooms[0]!.isLeft).toBe(true);
  for (const track of camera.tracks) expect(track.stop).toHaveBeenCalled();
});

it('[018-AC5] leaving the page turns the camera off and ends the broadcast', async () => {
  await goLive();
  cleanup();
  for (const track of camera.tracks) expect(track.stop).toHaveBeenCalled();
  expect(FakeRoom.rooms[0]!.isLeft).toBe(true);
  await waitFor(() => expect(sent()).toContain('DELETE /lives/live1'));
});

it('[018-AC1] a broadcast without a connection to LiveKit is taken back', async () => {
  FakeRoom.problem = new Error('no way');
  openSite('/live');
  await press('Сар кардан');
  await screen.findByText(/Пайваст нашуд/);
  await waitFor(() => expect(sent()).toEqual(['POST /lives', 'DELETE /lives/live1']));
  FakeRoom.problem = null;
  await press('Сар кардан');
  await screen.findByText('LIVE');
});

it('[018-AC2] an old broadcast can be ended from here', async () => {
  server.answers['POST /lives'] = () => refuse(409, 'ALREADY_LIVE', { id: 'live1' });
  openSite('/live');
  await press('Сар кардан');
  await press('Пахши пештараро тамом кардан');
  await waitFor(() => expect(screen.queryByText(/аллакай/)).toBeNull());
  expect(sent()).toEqual(['POST /lives', 'DELETE /lives/live1']);
});

it('[018-AC11] a viewer gets the picture of the owner and sees the end', async () => {
  openSite('/live/live1');
  const video = await screen.findByLabelText('Пахши зиндаи bobur');
  await waitFor(() => expect(FakeRoom.rooms[0]?.connected).toEqual(['wss://video.example', 'token']));
  const track = { attach: vi.fn(), detach: vi.fn() };
  FakeRoom.rooms[0]!.say('trackSubscribed', track);
  expect(track.attach).toHaveBeenCalledWith(video);
  expect(FakeRoom.rooms[0]!.published).toEqual([]);
  fireEvent.playing(video);
  await screen.findByText('LIVE');

  FakeRoom.rooms[0]!.say('disconnected', 5);
  await screen.findByText('Пахш тамом шуд');
  expect(camera.asked).toBe(0); // зрителю камера не нужна
});

it('[018-AC11] a viewer who leaves the page leaves the room', async () => {
  openSite('/live/live1');
  await waitFor(() => expect(FakeRoom.rooms[0]?.listeners.has('disconnected')).toBe(true));
  cleanup();
  await waitFor(() => expect(FakeRoom.rooms[0]!.isLeft).toBe(true));
});

it('[018-AC18] a missing broadcast shows a text, not a black screen', async () => {
  server.answers['GET /lives/live1'] = () => refuse(404, 'NOT_FOUND');
  openSite('/live/live1');
  await screen.findByText('Пахш тамом шуд');
  expect(sent()).toEqual([]);
});

it('[018-AC6] people who are live stand first in the row of stories, after my own circle', async () => {
  server.answers['GET /lives'] = () => Response.json({ enabled: true, items: [{ id: 'live1', author, isMine: false }] });
  openSite('/');
  const link = await screen.findByRole('link', { name: 'Пахши зиндаи bobur' });
  expect(link.getAttribute('href')).toBe('/live/live1');
  expect(link.textContent).toContain('LIVE');
  expect([...link.closest('ul')!.children].indexOf(link.closest('li')!)).toBe(1);
});

it('[018-AC6] the list is asked again every 10 seconds, a hidden tab does not ask', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  let asked = 0;
  let items = [{ id: 'live1', author, isMine: false }];
  server.answers['GET /lives'] = () => { asked += 1; return Response.json({ enabled: true, items }); };
  openSite('/');
  await screen.findByRole('link', { name: 'Пахши зиндаи bobur' });
  items = [];
  await vi.advanceTimersByTimeAsync(10_100);
  await waitFor(() => expect(screen.queryByRole('link', { name: 'Пахши зиндаи bobur' })).toBeNull());

  const hidden = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
  document.dispatchEvent(new Event('visibilitychange'));
  const before = asked;
  await vi.advanceTimersByTimeAsync(60_000);
  expect(asked).toBe(before);
  hidden.mockRestore();
  document.dispatchEvent(new Event('visibilitychange'));
});

it('[018-AC21] the button to go live is in the menu "Create" only when the server has LiveKit', async () => {
  const openMenu = async () => {
    openSite('/create');
    await userEvent.click(await screen.findByRole('button', { name: 'Сохтан' }));
  };
  await openMenu();
  expect(screen.queryByRole('link', { name: 'Пахши зинда' })).toBeNull();
  cleanup();
  server.answers['GET /lives'] = () => Response.json({ enabled: true, items: [] });
  await openMenu();
  expect((await screen.findByRole('link', { name: 'Пахши зинда' })).getAttribute('href')).toBe('/live');
});

it('[018-AC14] when the browser blocks the sound, a button turns it on', async () => {
  const room = await watchLive();
  expect(screen.queryByRole('button', { name: 'Овозро фаъол кардан' })).toBeNull();
  room.canPlaybackAudio = false;
  room.say('audioPlaybackChanged');
  await press('Овозро фаъол кардан');
  expect(room.startAudio).toHaveBeenCalled();
  room.canPlaybackAudio = true;
  room.say('audioPlaybackChanged');
  expect(screen.queryByRole('button', { name: 'Овозро фаъол кардан' })).toBeNull();
});

it('[018-AC15] the owner and the viewers see how many people watch', async () => {
  await goLive();
  FakeRoom.rooms[0]!.fill(3);
  expect(screen.getByText('Тамошобинон:').parentElement!.textContent).toContain('3');
  cleanup();
  const room = await watchLive();
  room.fill(2); // владелец и ещё один зритель: вместе со мной зрителей двое
  expect(screen.getByText('Тамошобинон:').parentElement!.textContent).toContain('2');
});

it('[018-AC16] a comment goes to the server and comes to everybody with the name', async () => {
  server.answers['POST /lives/live1/comments'] = () => new Response(null, { status: 204 });
  const room = await watchLive();
  const field = screen.getByLabelText<HTMLInputElement>('Коммент нависед');
  expect(field.maxLength).toBe(200);
  await user.type(field, '  Салом  ');
  await press('Фиристодан');
  await waitFor(() => expect(field.value).toBe(''));
  expect(server.sent.at(-1)).toEqual({ what: 'POST /lives/live1/comments', body: { text: 'Салом' } });
  expect(screen.queryByText('Салом')).toBeNull(); // свой комментарий тоже приходит от сервера

  room.tell(comment('c1', 'Салом'));
  expect(screen.getByText('Салом', { exact: false }).textContent).toBe('bobur Салом');
  for (let index = 0; index < 60; index += 1) room.tell(comment(`n${index}`, `номер ${index}`));
  expect(screen.getAllByText(/номер/)).toHaveLength(50);
});

it('[018-AC16] a comment that was not sent stays in the field', async () => {
  server.answers['POST /lives/live1/comments'] = () => refuse(429, 'TOO_SOON');
  await watchLive();
  await user.type(screen.getByLabelText('Коммент нависед'), 'Салом');
  await press('Фиристодан');
  expect((await screen.findByRole('alert')).textContent).toContain('Коммент нарафт');
  expect(screen.getByLabelText<HTMLInputElement>('Коммент нависед').value).toBe('Салом');
});

it('[018-AC17] a heart goes to the server, and a heart from the server flies on the screen', async () => {
  server.answers['POST /lives/live1/hearts'] = () => new Response(null, { status: 204 });
  const room = await watchLive();
  const heart = await button('Дил фиристодан');
  fireEvent.click(heart);
  fireEvent.click(heart); // слишком быстро: второй раз не отправляем
  expect(sent().filter((what) => what.endsWith('/hearts'))).toHaveLength(1);

  room.tell({ kind: 'heart', id: 'h1' });
  const flying = document.querySelector('[data-heart]')!;
  expect(flying).toBeTruthy();
  // jsdom не знает AnimationEvent, и React слушает там старое имя события
  fireEvent(flying, new Event('webkitAnimationEnd', { bubbles: true }));
  expect(document.querySelector('[data-heart]')).toBeNull();
});

it.each([
  [409, 'LIVE_FULL', /Ҷой пур аст/],
  [503, 'LIVE_UNAVAILABLE', /Хидмати видео ҳоло ҷавоб намедиҳад/],
])('[018-AC18] %i %s has its own text and "again" works', async (status, code, text) => {
  server.answers['POST /lives/live1/viewers'] = () => refuse(status, code);
  openSite('/live/live1');
  await screen.findByText(text);
  server.answers['POST /lives/live1/viewers'] = () => Response.json(entrance, { status: 201 });
  await press('Аз нав');
  await waitFor(() => expect(FakeRoom.rooms).toHaveLength(1));
});

it('[018-AC18] without a picture for 15 seconds there is a text', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  openSite('/live/live1');
  await waitFor(() => expect(FakeRoom.rooms[0]?.listeners.has('disconnected')).toBe(true));
  await vi.advanceTimersByTimeAsync(15_100);
  await screen.findByText(/Видео кушода нашуд/);
  expect(FakeRoom.rooms[0]!.isLeft).toBe(true);
});

it.each([
  ['the owner ended it', 5, 'Пахш тамом шуд'],
  ['I was put out: the text is the same, a block is not revealed', 4, 'Пахш тамом шуд'],
  ['I opened it in another tab', 2, 'Шумо ин пахшро дар ҷои дигар кушодед.'],
])('[018-AC8] the viewer is out because %s', async (_why, reason, text) => {
  const room = await watchLive();
  room.say('disconnected', reason);
  await screen.findByText(text);
  expect(screen.queryByText('LIVE')).toBeNull();
});

it('[018-AC13] when the connection of the owner is lost for good, the broadcast is ended at once', async () => {
  await goLive();
  FakeRoom.rooms[0]!.say('disconnected', undefined);
  await screen.findByText('Пайваст канда шуд, пахш тамом шуд.');
  await waitFor(() => expect(sent()).toContain('DELETE /lives/live1'));
  expect(camera.tracks[0]!.stop).toHaveBeenCalled();
});
