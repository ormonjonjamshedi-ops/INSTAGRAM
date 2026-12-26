import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { fakeCanvas, photo } from '../../test/fake-canvas';
import { fakeDialog } from '../../test/fake-dialog';
import { anna, noNetwork, profileOf, refuse, startFakeServer } from '../../test/fake-server';
import { resetVideo, video, videoFile } from '../../test/fake-video';
import { chatOf, messageOf } from '../../test/messages';
import { address, openSite } from '../../test/open-site';
import type { Story, StoryGroup } from './api';

vi.mock('mediabunny', async () => (await import('../../test/fake-video')).library);

let server: ReturnType<typeof startFakeServer>;
let play: ReturnType<typeof vi.fn>;
beforeEach(() => {
  resetVideo();
  fakeCanvas();
  fakeDialog();
  server = startFakeServer();
  URL.createObjectURL = () => 'blob:preview';
  URL.revokeObjectURL = vi.fn();
  play = vi.fn(() => Promise.resolve());
  HTMLMediaElement.prototype.play = play as never;
  HTMLMediaElement.prototype.pause = vi.fn();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
});

const card = (username: string) => ({ id: username, username, fullName: `Name ${username}`, avatarUrl: null });
const storyOf = (id: string, changes: Partial<Story> = {}): Story => ({
  id, media: { id: `f-${id}`, kind: 'IMAGE', url: `/api/media/f-${id}`, width: 100, height: 80 },
  createdAt: '2026-12-25T10:00:00.000Z', isSeen: false, isLiked: false, viewCount: null, ...changes,
});
const videoStory = (id: string) => storyOf(id, { media: { id: `f-${id}`, kind: 'VIDEO', url: `/api/media/f-${id}`, width: 100, height: 80 } });
const groupOf = (username: string, stories: Story[]): StoryGroup =>
  ({ author: card(username), isMe: username === 'anna', hasUnseen: stories.some((story) => !story.isSeen), stories });
const mine = (...ids: string[]) => groupOf('anna', ids.map((id) => storyOf(id, { isSeen: true, viewCount: 3 })));

const answerRow = (...groups: StoryGroup[]) => { server.answers['GET /stories'] = () => Response.json({ items: groups }); };
const main = () => within(screen.getByRole('main'));
const row = () => within(main().getByRole('region', { name: 'Story-ҳо' }));
const viewer = () => within(screen.getByRole('dialog'));
const sent = () => server.sent.map(({ what }) => what);
const press = (name: string | RegExp) => userEvent.click(viewer().getByRole('button', { name }));
const openFile = () => viewer().getByRole('img').getAttribute('src');
const load = () => fireEvent.load(viewer().getByRole('img'));

async function openHome() {
  openSite('/');
  await screen.findByText('Story-и шумо');
}
/** Opens the home page and presses the ring of a person. */
async function openStoriesOf(name: RegExp) {
  await openHome();
  await userEvent.click(await row().findByRole('button', { name }));
}

describe('the row', () => {
  it('[012-AC6] my story is first, then the others in the order of the server', async () => {
    answerRow(mine('m'), groupOf('bobur', [storyOf('b')]), groupOf('sabo', [storyOf('s', { isSeen: true })]));
    await openHome();
    await row().findByText('bobur');
    expect(row().getAllByRole('listitem').map((item) => item.textContent)).toEqual(['Story-и шумо', 'boburstory-и нав', 'saboдида шуд']);
  });

  it('[012-AC7] the ring of an unseen story has its own look and a text', async () => {
    answerRow(groupOf('bobur', [storyOf('b')]), groupOf('sabo', [storyOf('s', { isSeen: true })]));
    await openHome();
    const look = async (name: RegExp) => (await row().findByRole('button', { name })).querySelector('[data-ring]')!.getAttribute('data-ring');
    expect([await look(/bobur.*story-и нав/), await look(/sabo.*дида шуд/)]).toEqual(['new', 'seen']);
  });

  it('[012-AC7] my own active story has the ring of a new one, without a story there is none', async () => {
    const look = () => row().getByRole('button', { name: 'Story-и шумо' }).querySelector('[data-ring]')!.getAttribute('data-ring');
    await openHome();
    expect(look()).toBe('none');
    cleanup();
    answerRow(mine('m'));
    await openHome();
    await waitFor(() => expect(look()).toBe('new'));
  });

  it('[012-AC9] loading, empty, error; the feed still works', async () => {
    let finish = () => {};
    server.answers['GET /stories'] = () => new Promise((done) => { finish = () => done(refuse(500, 'INTERNAL_ERROR')); });
    await openHome();
    expect(row().getByRole('status').textContent).toBe('Бор мешавад');
    expect(await main().findByText('Ҳоло пост нест')).toBeDefined();
    finish();
    expect((await row().findByRole('alert')).textContent).toContain('Story-ҳо бор нашуданд');
    answerRow();
    await userEvent.click(row().getByRole('button', { name: 'Аз нав' }));
    await waitFor(() => expect(row().queryByRole('alert')).toBeNull());
    expect(row().getAllByRole('listitem')).toHaveLength(1);
  });
});

describe('a new story', () => {
  const choose = (file: File) => fireEvent.change(viewer().getByLabelText(/Интихоби файл|Файли дигар/), { target: { files: [file] } });
  const publish = () => viewer().findByRole('button', { name: 'Нашр кардан' });
  const openForm = async () => {
    await openHome();
    await waitFor(() => expect(row().queryByRole('status')).toBeNull());
    await userEvent.click(row().getByRole('button', { name: 'Story-и шумо' }));
  };
  const isOff = (button: HTMLElement) => (button as HTMLButtonElement).disabled;

  it.each([['photo', photo('png')], ['video', videoFile()]])('[012-AC1] a %s is shown first, then published', async (_name, file) => {
    await openForm();
    choose(file);
    await waitFor(async () => expect(isOff(await publish())).toBe(false));
    expect(sent()).toHaveLength(1); // only the file, nobody sees it yet
    server.answers['POST /stories'] = () => Response.json({ story: storyOf('new') }, { status: 201 });
    answerRow(mine('new'));
    await userEvent.click(await publish());
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(server.sent.at(-1)).toEqual({ what: 'POST /stories', body: { mediaId: 'photo' } });
    expect(await row().findByRole('button', { name: 'Story-и нав илова кардан' })).toBeDefined(); // the ring is mine now
  });

  it('[012-AC2] a wrong file is refused with the reason', async () => {
    await openForm();
    choose(photo('gif', 100, 'a.gif'));
    expect((await viewer().findByRole('alert')).textContent).toBe('a.gif: Танҳо JPG, PNG, WebP, MP4, WebM ё MOV');
    video.seconds = 31;
    choose(videoFile('long.mp4'));
    await waitFor(() => expect(viewer().getByRole('alert').textContent).toBe('long.mp4: Видео аз 30 сония дароз аст'));
    expect(sent()).toEqual([]);
  });

  it('[012-AC1] another file takes the place of the first one', async () => {
    await openForm();
    choose(photo('png', 100, 'one.png'));
    await viewer().findByRole('img', { name: 'one.png' });
    choose(photo('png', 100, 'two.png'));
    await viewer().findByRole('img', { name: 'two.png' });
    expect(viewer().getAllByRole('img')).toHaveLength(1);
  });

  it('[012-AC3] after an error the file stays, a second press makes no second story', async () => {
    await openForm();
    server.answers['POST /media'] = noNetwork;
    choose(photo('png', 100, 'me.png'));
    const again = await viewer().findByRole('button', { name: 'Аз нав' });
    delete server.answers['POST /media'];
    await userEvent.click(again);
    await waitFor(async () => expect(isOff(await publish())).toBe(false));

    server.answers['POST /stories'] = noNetwork;
    await userEvent.click(await publish());
    expect((await viewer().findByRole('alert')).textContent).toContain('шояд аллакай нашр шудааст');
    expect(viewer().getByRole('img', { name: 'me.png' })).toBeDefined();

    let finish = () => {};
    server.answers['POST /stories'] = () => new Promise((done) => { finish = () => done(refuse(400, 'VALIDATION_ERROR', { mediaId: 'INVALID' })); });
    const retry = viewer().getByRole('button', { name: 'Аз нав' });
    await userEvent.click(retry);
    await waitFor(() => expect(isOff(retry)).toBe(true));
    await userEvent.click(retry);
    expect(sent().filter((what) => what === 'POST /stories')).toHaveLength(2);
    await act(async () => finish());
    expect((await viewer().findByRole('alert')).textContent).toContain('Сервер ин файлро қабул накард');
  });
});

describe('watching', () => {
  it('[012-AC10] opens at the first unseen story, with the author and the time', async () => {
    answerRow(groupOf('bobur', [storyOf('1', { isSeen: true }), storyOf('2'), storyOf('3')]));
    await openStoriesOf(/bobur/);
    expect(openFile()).toBe('/api/media/f-2');
    expect(viewer().getByText('bobur')).toBeDefined();
    expect(viewer().getByRole('link').getAttribute('href')).toBe('/u/bobur');
    expect(viewer().getByText(/^25\.12\.2026/)).toBeDefined();
  });

  it('[012-AC10] when all are seen it opens the first one', async () => {
    answerRow(groupOf('bobur', [storyOf('1', { isSeen: true }), storyOf('2', { isSeen: true })]));
    await openStoriesOf(/bobur/);
    expect(openFile()).toBe('/api/media/f-1');
  });

  it('[012-AC11] five seconds, then the next story and the next person; loading does not count', async () => {
    answerRow(groupOf('bobur', [storyOf('1'), storyOf('2')]), groupOf('sabo', [storyOf('3')]));
    await openStoriesOf(/bobur/);
    vi.useFakeTimers();
    const wait = (time: number) => act(() => vi.advanceTimersByTimeAsync(time));
    await wait(20_000);
    expect(openFile()).toBe('/api/media/f-1'); // still loading
    load();
    await wait(4800);
    expect(openFile()).toBe('/api/media/f-1');
    await wait(300);
    expect(openFile()).toBe('/api/media/f-2');
    load();
    await wait(5100);
    expect(openFile()).toBe('/api/media/f-3');
    load();
    await wait(5100);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('[012-AC11] a video goes on when it ends', async () => {
    answerRow(groupOf('bobur', [videoStory('1'), storyOf('2')]));
    await openStoriesOf(/bobur/);
    const player = viewer().getByLabelText<HTMLVideoElement>('Видеои story: bobur');
    expect(play).not.toHaveBeenCalled();
    fireEvent.canPlay(player);
    expect(play).toHaveBeenCalled();
    fireEvent.ended(player);
    expect(openFile()).toBe('/api/media/f-2');
  });

  it('[012-AC12] the sides go on and back without arrows, close; the first story has no "back"', async () => {
    answerRow(groupOf('bobur', [storyOf('1'), storyOf('2')]));
    await openStoriesOf(/bobur/);
    expect(viewer().queryByRole('button', { name: 'Қаблӣ' })).toBeNull();
    await press('Навбатӣ');
    expect(openFile()).toBe('/api/media/f-2');
    expect(document.querySelector('.lucide-chevron-left, .lucide-chevron-right')).toBeNull();
    await press('Қаблӣ');
    expect(openFile()).toBe('/api/media/f-1');
    await press('Пӯшидан');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('[012-AC12] keys: arrows, Space, Escape', async () => {
    answerRow(groupOf('bobur', [storyOf('1'), storyOf('2')]));
    await openStoriesOf(/bobur/);
    await userEvent.keyboard('{ArrowRight}');
    expect(openFile()).toBe('/api/media/f-2');
    await userEvent.keyboard('{ArrowLeft}');
    expect(openFile()).toBe('/api/media/f-1');
    screen.getByRole('dialog').focus();
    await userEvent.keyboard(' ');
    expect(viewer().getByRole('button', { name: 'Давом додан' })).toBeDefined();
    fireEvent(screen.getByRole('dialog'), new Event('cancel', { cancelable: true })); // what the browser does on Escape
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('[012-AC12] a pause stops the time', async () => {
    answerRow(groupOf('bobur', [storyOf('1'), storyOf('2')]));
    await openStoriesOf(/bobur/);
    load();
    await press('Таваққуф');
    vi.useFakeTimers();
    await act(() => vi.advanceTimersByTimeAsync(20_000));
    expect(openFile()).toBe('/api/media/f-1');
  });

  it('[012-AC12] a video starts without sound, the button turns it on', async () => {
    answerRow(groupOf('bobur', [videoStory('1')]));
    await openStoriesOf(/bobur/);
    const player = viewer().getByLabelText<HTMLVideoElement>('Видеои story: bobur');
    expect(player.muted).toBe(true);
    await press('Овозро даргиронидан');
    expect(player.muted).toBe(false);
    expect(viewer().getByRole('button', { name: 'Овозро хомӯш кардан' })).toBeDefined();
  });

  it('[012-AC13] a broken file can be tried again or skipped, the time stands', async () => {
    answerRow(groupOf('bobur', [storyOf('1'), storyOf('2')]));
    await openStoriesOf(/bobur/);
    fireEvent.error(viewer().getByRole('img'));
    expect(viewer().getByRole('alert').textContent).toContain('Story кушода нашуд');
    await press('Аз нав');
    expect(openFile()).toBe('/api/media/f-1');
    fireEvent.error(viewer().getByRole('img'));
    await press('Навбатӣ');
    expect(openFile()).toBe('/api/media/f-2');
    expect(sent()).toEqual([]); // a story that was not shown is not "seen"
  });

  it('[012-AC21] a story is "seen" when its file is on the screen, my own story never', async () => {
    answerRow(mine('m'), groupOf('bobur', [storyOf('1')]));
    await openStoriesOf(/bobur/);
    expect(sent()).toEqual([]);
    load();
    expect(sent()).toEqual(['PUT /stories/1/view']);
    await press('Пӯшидан');
    await userEvent.click(row().getByRole('button', { name: 'Story-и шумо' }));
    load();
    expect(sent()).toHaveLength(1);
  });
});

describe('writing to the author', () => {
  const field = () => viewer().getByRole<HTMLInputElement>('textbox', { name: 'Паём фиристодан' });
  const written = () => server.sent.filter(({ what }) => what.endsWith('/messages')).map(({ body }) => body as { id: string; text: string; storyId: string });
  beforeEach(() => {
    answerRow(groupOf('bobur', [storyOf('1'), storyOf('2')]));
    server.answers['POST /conversations'] = () => Response.json({ conversation: chatOf({ id: 'c' }) });
    server.answers['POST /conversations/c/messages'] = () => Response.json({ message: messageOf('x') }, { status: 201 });
  });

  it('[012-AC30] Enter sends the text to our conversation', async () => {
    await openStoriesOf(/bobur/);
    await userEvent.type(field(), '  салом {Enter}');
    expect(await viewer().findByText('Паём фиристода шуд')).toBeDefined();
    expect(server.sent.find(({ what }) => what === 'POST /conversations')!.body).toEqual({ userId: 'bobur' });
    expect(written()).toEqual([{ id: expect.any(String), storyId: '1', text: 'салом' }]);
    expect(field().value).toBe('');
  });

  it('[012-AC30] the story waits while I write, the arrows and Space belong to the text', async () => {
    await openStoriesOf(/bobur/);
    load();
    await userEvent.type(field(), 'a b{ArrowLeft}{ArrowRight}');
    expect(field().value).toBe('a b');
    vi.useFakeTimers();
    await act(() => vi.advanceTimersByTimeAsync(20_000));
    expect(openFile()).toBe('/api/media/f-1');
  });

  it('[012-AC30] an error keeps the text, the second try is the same message', async () => {
    const accept = server.answers['POST /conversations/c/messages']!;
    server.answers['POST /conversations/c/messages'] = noNetwork;
    await openStoriesOf(/bobur/);
    await userEvent.type(field(), 'салом{Enter}');
    expect((await viewer().findByRole('alert')).textContent).toBe('Сервер ҷавоб надод');
    expect(field().value).toBe('салом');
    server.answers['POST /conversations/c/messages'] = accept;
    await press('Фиристодан');
    await viewer().findByText('Паём фиристода шуд');
    expect(new Set(written().map(({ id }) => id)).size).toBe(1);
  });

  it('[012-AC30] nothing to send without a text; my own story has no field', async () => {
    answerRow(mine('m'), groupOf('bobur', [storyOf('1')]));
    await openStoriesOf(/bobur/);
    await userEvent.type(field(), '   {Enter}');
    expect(sent().filter((what) => what.includes('conversations'))).toEqual([]);
    await press('Пӯшидан');
    await userEvent.click(row().getByRole('button', { name: 'Story-и шумо' }));
    expect(viewer().queryByRole('textbox')).toBeNull();
  });
});

describe('a like and sending', () => {
  const noContent = () => new Response(null, { status: 204 });
  const saba = { ...card('saba'), followState: 'following' };
  const share = () => within(screen.getByRole('dialog', { name: 'Мубодила' }));
  beforeEach(() => {
    answerRow(groupOf('bobur', [storyOf('1'), storyOf('2')]));
    server.answers['GET /users/anna/following'] = () => Response.json({ items: [saba], nextCursor: null });
    server.answers['POST /conversations'] = () => Response.json({ conversation: chatOf({ id: 'c' }) });
    server.answers['POST /conversations/c/messages'] = () => Response.json({ message: messageOf('x') }, { status: 201 });
  });

  it('[012-AC31] the heart changes at once, stays when I come back, and is taken away', async () => {
    server.answers['PUT /stories/1/like'] = noContent;
    server.answers['DELETE /stories/1/like'] = noContent;
    await openStoriesOf(/bobur/);
    await press('Like ба story');
    await press('Навбатӣ');
    expect(viewer().getByRole('button', { name: 'Like ба story' })).toBeDefined();
    await press('Қаблӣ');
    await press('Like-ро гирифтан');
    expect(viewer().getByRole('button', { name: 'Like ба story' })).toBeDefined();
    await waitFor(() => expect(sent().filter((what) => what.endsWith('/like'))).toEqual(['PUT /stories/1/like', 'DELETE /stories/1/like']));
  });

  it('[012-AC31] a like that did not come goes back and says so', async () => {
    server.answers['PUT /stories/1/like'] = noNetwork;
    await openStoriesOf(/bobur/);
    await press('Like ба story');
    expect((await viewer().findByRole('alert')).textContent).toContain('Like нарасид');
    expect(viewer().getByRole('button', { name: 'Like ба story' })).toBeDefined();
  });

  it('[012-AC31] I see who likes my story', async () => {
    answerRow(mine('m'));
    server.answers['GET /stories/m/viewers?limit=10'] = () => Response.json({ items: [{ ...card('bobur'), hasLiked: true }, { ...card('sabo'), hasLiked: false }], nextCursor: null });
    await openHome();
    await row().findByRole('button', { name: 'Story-и нав илова кардан' });
    await userEvent.click(row().getByRole('button', { name: 'Story-и шумо' }));
    await press('Диданд: 3');
    const people = await within(viewer().getByRole('region', { name: 'Тамошокунандагон' })).findAllByRole('listitem');
    expect(people.map((person) => within(person).queryByRole('img', { name: 'Ба ӯ писанд омад' }) !== null)).toEqual([true, false]);
    expect(viewer().queryByRole('button', { name: /Like|Фиристодани story/ })).toBeNull();
  });

  it('[012-AC30] the bubble opens the field', async () => {
    await openStoriesOf(/bobur/);
    await press('Ба муаллиф навиштан');
    expect(document.activeElement).toBe(viewer().getByRole('textbox'));
  });

  it('[012-AC33] the plane sends the story to people; the story waits and the keys do not turn it', async () => {
    await openStoriesOf(/bobur/);
    load();
    await press('Фиристодани story');
    await userEvent.click(await share().findByRole('checkbox', { name: 'Интихоб: saba' }));
    await userEvent.keyboard('{ArrowRight}');
    expect(screen.getByRole('img', { name: /bobur/ }).getAttribute('src')).toBe('/api/media/f-1');
    await userEvent.click(share().getByRole('button', { name: 'Фиристодан (1)' }));
    expect(await viewer().findByText('Story фиристода шуд')).toBeDefined();
    const message = server.sent.find(({ what }) => what === 'POST /conversations/c/messages')!;
    expect(message.body).toEqual({ id: expect.any(String), storyId: '1' });
  });
});

describe('my story', () => {
  it('[012-AC22] the number and the list of the people who watched', async () => {
    answerRow(mine('m'));
    server.answers['GET /stories/m/viewers?limit=10'] = () => Response.json({ items: [card('bobur')], nextCursor: 'next' });
    server.answers['GET /stories/m/viewers?limit=10&cursor=next'] = () => Response.json({ items: [card('sabo')], nextCursor: null });
    await openHome();
    await row().findByRole('button', { name: 'Story-и нав илова кардан' });
    await userEvent.click(row().getByRole('button', { name: 'Story-и шумо' }));
    await press('Диданд: 3');
    const list = within(viewer().getByRole('region', { name: 'Тамошокунандагон' }));
    expect((await list.findByRole('link', { name: /bobur/ })).getAttribute('href')).toBe('/u/bobur');
    await userEvent.click(list.getByRole('button', { name: 'Боз нишон деҳ' }));
    await list.findByRole('link', { name: /sabo/ });
  });

  it('[012-AC22] nobody has watched; the list did not load', async () => {
    answerRow(mine('m'));
    server.answers['GET /stories/m/viewers'] = () => refuse(500, 'INTERNAL_ERROR');
    await openHome();
    await row().findByRole('button', { name: 'Story-и нав илова кардан' });
    await userEvent.click(row().getByRole('button', { name: 'Story-и шумо' }));
    await press('Диданд: 3');
    await viewer().findByRole('alert');
    server.answers['GET /stories/m/viewers'] = () => Response.json({ items: [], nextCursor: null });
    await userEvent.click(within(viewer().getByRole('alert')).getByRole('button'));
    expect(await viewer().findByText('Ҳоло касе надидааст')).toBeDefined();
  });

  it('[012-AC19] [012-AC23] the story of another person has no "delete" and no number', async () => {
    answerRow(groupOf('bobur', [storyOf('1')]));
    await openStoriesOf(/bobur/);
    expect(viewer().queryByRole('button', { name: /Нест кардан|Диданд/ })).toBeNull();
  });

  it('[012-AC18] deleting asks first, an error is shown, then the next story opens', async () => {
    answerRow(mine('1', '2'));
    await openHome();
    await row().findByRole('button', { name: 'Story-и нав илова кардан' });
    await userEvent.click(row().getByRole('button', { name: 'Story-и шумо' }));
    await press('Нест кардан');
    expect(sent()).toEqual([]);
    server.answers['DELETE /stories/1'] = noNetwork;
    await press('Нест кардан');
    expect((await viewer().findByRole('alert')).textContent).toBe('Story нест карда нашуд');
    server.answers['DELETE /stories/1'] = () => new Response(null, { status: 204 });
    await press('Нест кардан');
    await waitFor(() => expect(openFile()).toBe('/api/media/f-2'));
    server.answers['DELETE /stories/2'] = () => refuse(404, 'NOT_FOUND'); // it is gone already
    await press('Нест кардан');
    await press('Нест кардан');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });
});

describe('the profile and the archive', () => {
  const bobur = { ...anna, id: '2', username: 'bobur' };
  const showBobur = (canViewContent: boolean) => {
    server.answers['GET /users/bobur'] = () => Response.json({ profile: profileOf(bobur, { isMe: false, canViewContent }) });
  };

  it('[012-AC8] the profile photo has a ring and opens the stories', async () => {
    showBobur(true);
    server.answers['GET /users/bobur/stories'] = () => Response.json({ group: groupOf('bobur', [storyOf('1')]) });
    openSite('/u/bobur');
    await userEvent.click(await screen.findByRole('button', { name: 'Дидани story-и нав: bobur' }));
    expect(openFile()).toBe('/api/media/f-1');
  });

  it('[012-AC8] a private profile has no ring and does not even ask', async () => {
    showBobur(false);
    const ask = vi.fn(() => Response.json({ group: null }));
    server.answers['GET /users/bobur/stories'] = ask;
    openSite('/u/bobur');
    await screen.findByRole('heading', { name: 'bobur' });
    expect(screen.queryByRole('button', { name: /Дидани story/ })).toBeNull();
    expect(ask).not.toHaveBeenCalled();
    expect(screen.queryByRole('link', { name: 'Архиви story' })).toBeNull(); // [012-AC16]
  });

  it('[012-AC15] my profile has a button to the archive, the archive opens any story', async () => {
    server.answers['GET /me/stories/archive?limit=10'] = () => Response.json({ items: mine('1', '2').stories, nextCursor: 'next' });
    server.answers['GET /me/stories/archive?limit=10&cursor=next'] = () => Response.json({ items: mine('3').stories, nextCursor: null });
    openSite('/u/anna');
    await userEvent.click(await screen.findByRole('link', { name: 'Архиви story' }));
    expect(address()).toBe('/stories/archive');
    expect(await main().findAllByRole('listitem')).toHaveLength(2);
    await userEvent.click(main().getByRole('button', { name: 'Боз нишон деҳ' }));
    await waitFor(() => expect(main().getAllByRole('listitem')).toHaveLength(3));
    await userEvent.click(main().getAllByRole('button', { name: /^Дидани story аз 25\.12\.2026/ })[1]!);
    expect(openFile()).toBe('/api/media/f-2');
    expect(viewer().getByRole('button', { name: 'Диданд: 3' })).toBeDefined();
  });

  it('[012-AC15] the empty archive and an error', async () => {
    server.answers['GET /me/stories/archive'] = noNetwork;
    openSite('/stories/archive');
    await screen.findByRole('navigation');
    const alert = within(await main().findByRole('alert'));
    delete server.answers['GET /me/stories/archive'];
    await userEvent.click(alert.getByRole('button', { name: 'Аз нав' }));
    expect(await main().findByText('Архив холӣ аст')).toBeDefined();
  });
});
