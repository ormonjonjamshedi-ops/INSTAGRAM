// The menu of a chat: muting and deleting it from my list.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { noNetwork, startFakeServer } from '../../test/fake-server';
import { chatOf, listOf, messageOf, noContent, stubScroll } from '../../test/messages';
import { address, openSite } from '../../test/open-site';
import type { Conversation } from './api';

let server: ReturnType<typeof startFakeServer>;
beforeEach(() => {
  server = startFakeServer();
  stubScroll();
  server.answers['PUT /conversations/c1/read'] = noContent;
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function serve(changes: Partial<Conversation> = {}) {
  const conversation = chatOf({ last: messageOf('first'), ...changes });
  server.answers['GET /conversations/c1'] = () => Response.json({ conversation });
  server.answers['GET /conversations?box=main'] = listOf([conversation]);
  server.answers['GET /conversations/c1/messages'] = listOf([messageOf('first')]);
}
async function openMenu(changes: Partial<Conversation> = {}) {
  serve(changes);
  openSite('/messages/c1');
  await userEvent.click(await screen.findByRole('button', { name: 'Танзими сӯҳбат' }));
  return within(await screen.findByRole('dialog', { name: 'Танзими сӯҳбат' }));
}
const press = (box: ReturnType<typeof within>, name: string) => userEvent.click(box.getByRole('button', { name }));
const sent = () => server.sent.map(({ what }) => what);
const group = { person: null, group: { name: 'Дӯстон', photoUrl: null, memberCount: 3, isAdmin: false } };

describe('muting', () => {
  it.each([['a person', {}], ['a group', group]])('[033-AC5] the switch for %s tells the server', async (_who, changes) => {
    const menu = await openMenu(changes);
    server.answers['PUT /conversations/c1/mute'] = () => { serve({ ...changes, isMuted: true }); return noContent(); };
    server.answers['DELETE /conversations/c1/mute'] = () => { serve(changes); return noContent(); };
    const turn = menu.getByRole<HTMLInputElement>('checkbox', { name: 'Хомӯш кардан' });
    expect(turn.checked).toBe(false);
    await userEvent.click(turn);
    await waitFor(() => expect(turn.checked).toBe(true));
    await userEvent.click(turn);
    await waitFor(() => expect(turn.checked).toBe(false));
    expect(sent()).toEqual(['PUT /conversations/c1/mute', 'DELETE /conversations/c1/mute']);
  });

  it('[033-AC4] a muted chat has a sign and no unread point in the list', async () => {
    serve({ isMuted: true, isUnread: true });
    openSite('/messages');
    expect(await screen.findByText('Хомӯш')).toBeDefined();
    expect(screen.queryByText('Нахонда')).toBeNull();
  });

  it('[033-AC16] without the server the switch stays and the reason is shown', async () => {
    const menu = await openMenu();
    server.answers['PUT /conversations/c1/mute'] = noNetwork;
    await userEvent.click(menu.getByRole('checkbox', { name: 'Хомӯш кардан' }));
    expect((await menu.findByRole('alert')).textContent).toContain('Нашуд');
    expect(menu.getByRole<HTMLInputElement>('checkbox').checked).toBe(false);
  });
});

describe('deleting a chat from my list', () => {
  it('[033-AC6] asks first, then goes back to the list', async () => {
    const menu = await openMenu();
    server.answers['DELETE /conversations/c1'] = () => { server.answers['GET /conversations?box=main'] = listOf([]); return noContent(); };
    await press(menu, 'Нест кардани сӯҳбат');
    expect(sent()).toEqual([]);
    await press(menu, 'Ҳа, нест кардан');
    await waitFor(() => expect(address()).toBe('/messages'));
    expect(sent()).toEqual(['DELETE /conversations/c1']);
    expect(await screen.findByText('Ҳоло сӯҳбат нест')).toBeDefined();
  });

  it('[033-AC16] without the server the chat stays', async () => {
    const menu = await openMenu();
    server.answers['DELETE /conversations/c1'] = noNetwork;
    await press(menu, 'Нест кардани сӯҳбат');
    await press(menu, 'Ҳа, нест кардан');
    expect((await menu.findByRole('alert')).textContent).toContain('Нашуд');
    expect(address()).toBe('/messages/c1');
  });

  it('[033-AC6] a group has no such button', async () => {
    const menu = await openMenu(group);
    expect(menu.queryByRole('button', { name: 'Нест кардани сӯҳбат' })).toBeNull();
  });

  it('[033-AC6] a request has no menu: there is "decline" for it', async () => {
    serve({ isRequest: true });
    openSite('/messages/c1');
    await screen.findByRole('button', { name: 'Рад кардан' });
    expect(screen.queryByRole('button', { name: 'Танзими сӯҳбат' })).toBeNull();
  });
});
