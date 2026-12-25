import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { refuse, startFakeServer } from '../../test/fake-server';
import { FakeRoom, fakeCamera } from '../../test/fake-livekit';
import { openSite } from '../../test/open-site';

vi.mock('livekit-client', async () => (await import('../../test/fake-livekit')).library);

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

  FakeRoom.rooms[0]!.say('disconnected');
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
