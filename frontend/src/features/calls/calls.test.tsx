import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { fake, makeLiveKit } from '../../test/fake-livekit';
import { refuse, startFakeServer } from '../../test/fake-server';
import { stubLive } from '../../test/live';
import { chatOf, listOf, messageOf, noContent, stubScroll } from '../../test/messages';
import { openSite } from '../../test/open-site';
import type { Message } from '../messages/api';
import type { Call } from './api';

vi.mock('livekit-client', () => makeLiveKit());

const annaIn = { id: '1', username: 'anna', fullName: 'Anna Karimova', avatarUrl: null, identity: 'me' };
const boburIn = { id: '2', username: 'bobur', fullName: 'Bobur Aliev', avatarUrl: null, identity: 'bobur' };
const callOf = (changes: Partial<Call> = {}): Call => ({
  id: 'k1', conversationId: 'c1', kind: 'VOICE', title: 'Bobur Aliev', photoUrl: null, isGroup: false,
  isRinging: false, isIn: false, isAnswered: false, startedAt: new Date().toISOString(), people: [boburIn], ...changes,
});
const mine = (changes: Partial<Call> = {}) => callOf({ isIn: true, people: [annaIn], ...changes });

let server: ReturnType<typeof startFakeServer>;
let sounds: number;
beforeEach(() => {
  fake.reset();
  server = startFakeServer();
  stubScroll();
  sounds = 0;
  vi.stubGlobal('navigator', Object.assign(Object.create(navigator), { mediaDevices: { getUserMedia: vi.fn() } }));
  vi.stubGlobal('AudioContext', class {
    state = 'suspended'; // the browser does not allow the sound
    constructor() { sounds += 1; }
    resume() { return Promise.reject(new Error('not allowed')); }
    close() { sounds -= 1; return Promise.resolve(); }
  });
  server.answers['PUT /conversations/c1/read'] = noContent;
  server.answers['DELETE /calls/k1/me'] = () => {
    setCalls();
    return noContent();
  };
  setCalls();
  showChat();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

const setCalls = (...items: Call[]) => { server.answers['GET /calls'] = () => Response.json({ enabled: true, items }); };
function showChat(changes: Parameters<typeof chatOf>[0] = {}, messages: Message[] = [messageOf('m1')]) {
  server.answers['GET /conversations/c1'] = () => Response.json({ conversation: chatOf({ canCall: true, ...changes }) });
  server.answers['GET /conversations/c1/messages'] = listOf(messages);
}
/** The server opens the door to this call. */
const letIn = (what: string, call: Call) => {
  server.answers[what] = () => {
    setCalls(call);
    return Response.json({ call, url: 'wss://fake', token: 'the-token' });
  };
};
const sent = (what: string) => server.sent.filter((one) => one.what === what);
const button = (name: string) => screen.findByRole('button', { name });
const press = async (name: string) => userEvent.click(await button(name));

/** I call Bobur, and the window of the call is open. */
async function callBobur(name = 'Занги овозӣ', changes: Partial<Call> = {}) {
  letIn('POST /conversations/c1/call', mine({ kind: name === 'Занги видеоӣ' ? 'VIDEO' : 'VOICE', ...changes }));
  openSite('/messages/c1');
  await press(name);
  await button('Микрофонро хомӯш кардан');
  return fake.rooms[0]!;
}

describe('the buttons', () => {
  it('[032-AC1] LiveKit is loaded and the microphone is asked only after the press', async () => {
    openSite('/messages/c1');
    await button('Занги овозӣ');
    expect(fake.isLoaded).toBe(false);
    expect(fake.tracks).toEqual([]);
    letIn('POST /conversations/c1/call', mine());
    await press('Занги овозӣ');
    expect(await screen.findByText('Занг рафта истодааст…')).toBeTruthy();
    expect(sent('POST /conversations/c1/call')[0]!.body).toEqual({ kind: 'VOICE' });
    expect(fake.rooms[0]!.token).toBe('the-token');
    expect(fake.tracks.map((track) => track.kind)).toEqual(['audio']);
  });

  it('[032-AC1] a video call opens the camera too', async () => {
    await callBobur('Занги видеоӣ');
    expect(sent('POST /conversations/c1/call')[0]!.body).toEqual({ kind: 'VIDEO' });
    expect(fake.tracks.map((track) => track.kind)).toEqual(['audio', 'video']);
    expect(within(screen.getByRole('list', { name: 'Иштирокчиён' })).getByLabelText('Шумо').tagName).toBe('VIDEO');
  });

  it('[032-AC3] there are no buttons before the talk is accepted', async () => {
    showChat({ canCall: false });
    openSite('/messages/c1');
    await screen.findByText('text m1');
    expect(screen.queryByRole('button', { name: 'Занги овозӣ' })).toBeNull();
  });

  it.each(['no keys', 'an older server'])('[032-AC15] %s: no buttons, the chat works', async (what) => {
    server.answers['GET /calls'] = () => (what === 'no keys' ? Response.json({ enabled: false, items: [] }) : refuse(404, 'NOT_FOUND'));
    openSite('/messages/c1');
    await screen.findByText('text m1');
    expect(screen.queryByRole('button', { name: 'Занги видеоӣ' })).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it.each([
    ['032-AC10', 409, 'PERSON_BUSY', 'Ин кас ҳоло банд аст.'],
    ['032-AC10', 409, 'IN_CALL', 'Шумо аллакай дар занг ҳастед.'],
    ['032-AC7', 409, 'CALL_FULL', 'Занг пур аст: то 10 нафар.'],
    ['032-AC14', 503, 'CALLS_UNAVAILABLE', 'Занг пайваст нашуд. Аз нав кӯшиш кунед.'],
  ])('[%s] the server says %i %s: a clear text, and the microphone is off', async (_ac, status, code, text) => {
    server.answers['POST /conversations/c1/call'] = () => refuse(status, code);
    openSite('/messages/c1');
    await press('Занги овозӣ');
    expect((await screen.findByRole('alert')).textContent).toBe(text);
    expect(fake.tracks.every((track) => track.isStopped)).toBe(true);
    expect(screen.queryByRole('dialog', { name: 'Занг' })?.textContent).toContain(text); // the window of the call is gone
    expect(sent('DELETE /calls/k1/me')).toEqual([]);
  });
});

describe('an incoming call', () => {
  const ringing = callOf({ isRinging: true });

  it('[032-AC4] it is shown on any page, also when the browser does not allow the sound', async () => {
    setCalls(ringing);
    openSite('/search');
    const window = await screen.findByRole('dialog', { name: 'Занги омада' });
    expect(within(window).getByText('Bobur Aliev')).toBeTruthy();
    expect(within(window).getByText('занги овозӣ')).toBeTruthy();
    expect(sounds).toBe(1);
    expect(fake.tracks).toEqual([]);
  });

  it('[032-AC4] the live signal brings it without a reload', async () => {
    vi.stubEnv('SERVER_ADDRESS', 'https://api.example');
    const lines = stubLive();
    server.answers['POST /live/ticket'] = () => Response.json({ ticket: 'one' });
    openSite('/messages/c1');
    await button('Занги овозӣ');
    await waitFor(() => expect(lines).toHaveLength(1));
    lines[0]!.open();
    setCalls(ringing);
    lines[0]!.say({ type: 'call', conversationId: 'c1' });
    expect(await screen.findByRole('dialog', { name: 'Занги омада' })).toBeTruthy();
    // I have answered in another tab.
    setCalls(callOf({ isIn: true, isAnswered: true }));
    lines[0]!.say({ type: 'call', conversationId: 'c1' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(sounds).toBe(0);
  });

  it('[032-AC5] "accept" opens the call and stops the sound', async () => {
    setCalls(ringing);
    letIn('POST /calls/k1/join', callOf({ isIn: true, isAnswered: true, people: [boburIn, annaIn] }));
    openSite('/');
    await press('Қабул');
    expect(await screen.findByRole('timer')).toBeTruthy();
    expect(screen.queryByRole('dialog', { name: 'Занги омада' })).toBeNull();
    expect(sounds).toBe(0);
  });

  it('[032-AC5] "decline" closes the window and tells the server', async () => {
    setCalls(ringing);
    server.answers['POST /calls/k1/decline'] = noContent;
    openSite('/');
    await press('Рад кардан');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(sent('POST /calls/k1/decline')).toHaveLength(1);
    expect(sounds).toBe(0);
    expect(fake.tracks).toEqual([]);
  });

  it('[032-AC6] a group: the chat shows how many people are there and lets me in', async () => {
    const group = callOf({ isGroup: true, title: 'Дӯстон', isAnswered: true, people: [boburIn, { ...annaIn, id: '3', fullName: 'Vera', identity: 'vera' }] });
    setCalls(group);
    showChat({ person: null, group: { name: 'Дӯстон', photoUrl: null, memberCount: 3, isAdmin: false } });
    letIn('POST /calls/k1/join', { ...group, isIn: true, people: [...group.people, annaIn] });
    openSite('/messages/c1');
    expect(await screen.findByText('Занг рафта истодааст · 2 нафар')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Занги овозӣ' })).toBeNull();
    await press('Даромадан');
    expect(await button('Баромадан аз занг')).toBeTruthy();
  });

  it('[032-AC7] the call is full', async () => {
    setCalls(callOf({ isGroup: true }));
    server.answers['POST /calls/k1/join'] = () => refuse(409, 'CALL_FULL');
    openSite('/messages/c1');
    await press('Даромадан');
    expect((await screen.findByRole('alert')).textContent).toBe('Занг пур аст: то 10 нафар.');
  });
});

describe('in the call', () => {
  it('[032-AC2] every person has a place: a video, or a photo and a name', async () => {
    const room = await callBobur('Занги овозӣ', { isAnswered: true, people: [annaIn, boburIn] });
    const bobur = room.enter('bobur');
    const people = within(screen.getByRole('list', { name: 'Иштирокчиён' }));
    expect(people.getAllByRole('listitem')).toHaveLength(2);
    expect(people.getByText('Bobur Aliev')).toBeTruthy();
    expect(document.querySelector('video')).toBeNull();

    const sound = { kind: 'audio', attach: vi.fn(), detach: vi.fn() };
    room.emit('trackSubscribed', sound);
    expect(sound.attach).toHaveBeenCalled();
    bobur.camera = fake.tracks[0]!;
    room.emit('trackUnmuted');
    expect(people.getByLabelText('Bobur Aliev').tagName).toBe('VIDEO');
    expect(bobur.camera.attach).toHaveBeenCalled();
  });

  it('[032-AC13] the microphone and the camera are switched, and others see it', async () => {
    const room = await callBobur();
    const bobur = room.enter('bobur');
    bobur.isMicrophoneEnabled = false;
    room.emit('trackMuted');
    expect(screen.getAllByRole('img', { name: 'Микрофон хомӯш аст' })).toHaveLength(1);

    await press('Микрофонро хомӯш кардан');
    expect(room.localParticipant.isMicrophoneEnabled).toBe(false);
    await press('Микрофонро фурӯзон кардан');
    expect(room.localParticipant.isMicrophoneEnabled).toBe(true);
    await press('Камераро фурӯзон кардан');
    expect(room.localParticipant.isCameraEnabled).toBe(true);
    const camera = fake.tracks.at(-1)!;
    await press('Камераро хомӯш кардан');
    expect(camera.isStopped).toBe(true);
  });

  it('[032-AC13] leaving turns everything off and tells the server', async () => {
    const room = await callBobur('Занги видеоӣ');
    await press('Баромадан аз занг');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(room.state).toBe('disconnected');
    expect(fake.tracks.every((track) => track.isStopped)).toBe(true);
    await waitFor(() => expect(sent('DELETE /calls/k1/me')).toHaveLength(1));
    expect(await button('Занги овозӣ')).toBeTruthy();
  });

  it('[032-AC13] the person leaves while the call is still opening: nothing stays on', async () => {
    let answer: (response: Response) => void = () => {};
    server.answers['POST /conversations/c1/call'] = () => new Promise((done) => { answer = done; });
    openSite('/messages/c1');
    await press('Занги видеоӣ');
    await waitFor(() => expect(sent('POST /conversations/c1/call')).toHaveLength(1));
    await press('Баромадан аз занг');
    answer(Response.json({ call: mine(), url: 'wss://fake', token: 'x' }));
    await waitFor(() => expect(sent('DELETE /calls/k1/me')).toHaveLength(1));
    expect(fake.rooms).toEqual([]);
    expect(fake.tracks.every((track) => track.isStopped)).toBe(true);
  });

  it('[032-AC4] a small window lets me use the site, and the call goes on', async () => {
    const room = await callBobur();
    await press('Хурд кардан');
    expect(screen.queryByRole('dialog')).toBeNull();
    await userEvent.click(screen.getAllByRole('link', { name: 'Ҷустуҷӯ' })[0]!);
    expect(room.state).toBe('connected');
    await press('Кушодани занг');
    expect(screen.getByRole('dialog', { name: 'Занг' })).toBeTruthy();
  });

  it('[032-AC8] the other person has left: the call closes without an error', async () => {
    const room = await callBobur();
    setCalls();
    room.emit('disconnected', 5);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.queryByRole('alert')).toBeNull();
    expect(fake.tracks.every((track) => track.isStopped)).toBe(true);
  });

  it('[032-AC14] a broken connection is shown, and it can come back', async () => {
    const room = await callBobur();
    room.emit('reconnecting');
    expect(screen.getByRole('alert').textContent).toContain('Алоқа канда шуд');
    room.emit('reconnected');
    expect(screen.queryByRole('alert')).toBeNull();
    room.emit('disconnected', 0);
    expect((await screen.findByRole('alert')).textContent).toContain('Интернетро санҷед');
  });

  it('[032-AC5] opened in another tab: this one closes, but I stay in the call', async () => {
    const room = await callBobur();
    room.emit('disconnected', 2);
    expect((await screen.findByRole('alert')).textContent).toBe('Занг дар равзанаи дигар кушода шуд.');
    expect(sent('DELETE /calls/k1/me')).toEqual([]);
  });
});

describe('something is wrong', () => {
  it.each([
    ['NotAllowedError', 'Браузер ба микрофон иҷозат надод'],
    ['NotFoundError', 'Микрофон ёфт нашуд'],
    ['NotReadableError', 'Микрофон кор накард'],
  ])('[032-AC14] the microphone, %s: the reason, and nobody is called', async (name, text) => {
    fake.microphoneError = name;
    openSite('/messages/c1');
    await press('Занги овозӣ');
    expect((await screen.findByRole('alert')).textContent).toContain(text);
    expect(sent('POST /conversations/c1/call')).toEqual([]);
  });

  it('[032-AC14] without the camera the video call still works by voice', async () => {
    fake.cameraError = 'NotAllowedError';
    const room = await callBobur('Занги видеоӣ');
    expect(screen.getByRole('alert').textContent).toContain('Браузер ба камера иҷозат надод');
    expect(room.state).toBe('connected');
  });

  it('[032-AC14] LiveKit does not answer: the reason, and I leave the call', async () => {
    fake.isBroken = true;
    letIn('POST /conversations/c1/call', mine());
    openSite('/messages/c1');
    await press('Занги овозӣ');
    expect((await screen.findByRole('alert')).textContent).toBe('Занг пайваст нашуд. Аз нав кӯшиш кунед.');
    expect(fake.tracks.every((track) => track.isStopped)).toBe(true);
    await waitFor(() => expect(sent('DELETE /calls/k1/me')).toHaveLength(1));
  });
});

it('[032-AC8] [032-AC9] the lines about calls in the chat', async () => {
  const event = { kind: 'EVENT', text: null, sender: { id: '2', username: 'bobur', fullName: 'Bobur Aliev', avatarUrl: null } } as const;
  showChat({}, [
    messageOf('e1', { ...event, event: 'CALL', durationSec: 65 }),
    messageOf('e2', { ...event, event: 'MISSED' }),
    messageOf('e3', { ...event, event: 'MISSED', isMine: true }),
  ]);
  openSite('/messages/c1');
  expect(await screen.findByText('Занг · 1:05')).toBeTruthy();
  expect(screen.getByText('Bobur Aliev занг зад, ҷавоб нашуд')).toBeTruthy();
  expect(screen.getByText('Занги шумо беҷавоб монд')).toBeTruthy();
});

it('[032-AC16] with the keyboard: Escape makes the window small, all buttons have names', async () => {
  const room = await callBobur('Занги овозӣ', { isAnswered: true });
  for (let i = 0; i < 9; i += 1) room.enter(`p${i}`);
  expect(screen.getAllByRole('listitem', { name: '' }).length).toBeGreaterThanOrEqual(10);
  for (const one of within(screen.getByRole('dialog')).getAllByRole('button')) expect(one.getAttribute('aria-label')).toBeTruthy();
  screen.getByRole('dialog').dispatchEvent(new Event('cancel', { cancelable: true }));
  await button('Кушодани занг');
  expect(room.state).toBe('connected');
});
