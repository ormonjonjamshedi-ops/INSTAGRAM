// Экраны подписок: сервер здесь ненастоящий, он помнит, что прислал сайт.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { anna, noNetwork, profileOf, refuse, startFakeServer } from '../../test/fake-server';
import { address, openSite } from '../../test/open-site';
import type { FollowState } from './api';

let server: ReturnType<typeof startFakeServer>;
beforeEach(() => {
  server = startFakeServer();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  localStorage.clear();
});

/** Открывает страницу и ждёт меню: до него на экране только логотип. */
async function open(path: string) {
  openSite(path);
  await screen.findByRole('navigation');
}
const main = () => within(screen.getByRole('main'));
const column = () => within(screen.getByRole('complementary'));
const person = (name: string, followState: FollowState = 'none') => ({ id: name, username: name, fullName: `Name ${name}`, avatarUrl: null, followState });
const page = (items: object[], nextCursor: string | null = null) => Response.json({ items, nextCursor, total: items.length });
const click = async (name: string) => userEvent.click(await main().findByRole('button', { name }));
const sent = () => server.sent.map(({ what }) => what);
const done = () => new Response(null, { status: 204 });

/** Чужой профиль, который меняется после подписки, как на настоящем сервере. */
function boburs(changes: Partial<ReturnType<typeof profileOf>> = {}) {
  let profile = profileOf(anna, { id: '2', username: 'bobur', fullName: 'Bobur Aliev', isMe: false, ...changes });
  server.answers['GET /users/bobur'] = () => Response.json({ profile });
  server.answers['PUT /users/2/follow'] = () => {
    const followState: FollowState = profile.isPrivate ? 'requested' : 'following';
    profile = { ...profile, followState, counts: { ...profile.counts, followers: profile.isPrivate ? 0 : 1 } };
    return Response.json({ followState });
  };
  server.answers['DELETE /users/2/follow'] = () => {
    profile = { ...profile, followState: 'none', counts: { ...profile.counts, followers: 0 } };
    return done();
  };
}

describe('follow button', () => {
  it('[006-AC3] follow, then pressing again brings the follow button back', async () => {
    boburs();
    await open('/u/bobur');
    await click('Обуна шудан: bobur');
    expect(await main().findByRole('button', { name: 'Обуна ҳастед: bobur' })).toBeDefined();
    expect(await main().findByRole('link', { name: '1 обуначӣ' })).toBeDefined();
    await click('Обуна ҳастед: bobur');
    expect(await main().findByRole('button', { name: 'Обуна шудан: bobur' })).toBeDefined();
    expect(sent()).toEqual(['PUT /users/2/follow', 'DELETE /users/2/follow']);
  });

  it('[006-AC2] a private account: the lock, the numbers without links, the request', async () => {
    boburs({ isPrivate: true, canViewContent: false });
    await open('/u/bobur');
    expect(await main().findByText('Ин аккаунт пӯшида аст')).toBeDefined();
    expect(main().queryByRole('tab')).toBeNull();
    expect(main().getByText('обуначӣ', { exact: false }).closest('a')).toBeNull();
    await click('Обуна шудан: bobur');
    expect(await main().findByRole('button', { name: 'Дархост фиристода шуд: bobur' })).toBeDefined();
  });

  it('[006-AC25] a failed follow keeps the old state and shows an error', async () => {
    boburs();
    server.answers['PUT /users/2/follow'] = noNetwork;
    await open('/u/bobur');
    await click('Обуна шудан: bobur');
    expect((await main().findByRole('alert')).textContent).toBe('Нашуд. Аз нав кӯшиш кунед.');
    expect(main().getByRole('button', { name: 'Обуна шудан: bobur' })).toHaveProperty('disabled', false);
  });

  it('[006-AC16] my own profile has no follow button', async () => {
    await open('/u/anna');
    await main().findByRole('heading', { name: 'anna' });
    expect(main().queryByRole('button', { name: /anna/ })).toBeNull();
  });
});

describe('people', () => {
  it('[006-AC21] [006-AC22] find friends shows people, their buttons and more of them', async () => {
    server.answers['GET /users/suggestions'] = () => page([person('bobur'), person('closed', 'requested')], 'next1');
    server.answers['GET /users/suggestions?limit=10&cursor=next1'] = () => page([person('dilshod')]);
    server.answers['PUT /users/bobur/follow'] = () => Response.json({ followState: 'following' });
    openSite('/welcome/friends');
    expect(await screen.findByRole('button', { name: 'Дархост фиристода шуд: closed' })).toBeDefined();
    await userEvent.click(screen.getByRole('button', { name: 'Обуна шудан: bobur' }));
    expect(await screen.findByRole('button', { name: 'Обуна ҳастед: bobur' })).toBeDefined(); // человек остался на месте
    await userEvent.click(screen.getByRole('button', { name: 'Боз нишон деҳ' }));
    expect(await screen.findByRole('link', { name: /dilshod/ })).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Боз нишон деҳ' })).toBeNull();
  });

  it('[006-AC23] the right column asks for five people', async () => {
    server.answers['GET /users/suggestions?limit=5'] = () => page([person('bobur')], 'next1');
    await open('/');
    expect(await column().findByRole('button', { name: 'Обуна шудан: bobur' })).toBeDefined();
    expect(column().queryByRole('button', { name: 'Боз нишон деҳ' })).toBeNull();
  });

  it('[006-AC24] loading, failed and empty lists are explained', async () => {
    let answer: (response: Response) => void = () => {};
    server.answers['GET /users/anna/followers'] = () => new Promise((resolve) => { answer = resolve; });
    await open('/u/anna/followers');
    expect(await main().findByText('Бор мешавад')).toBeDefined();
    answer(refuse(500, 'INTERNAL_ERROR'));
    expect(await main().findByText('Рӯйхат бор нашуд')).toBeDefined();
    delete server.answers['GET /users/anna/followers'];
    await click('Аз нав');
    expect(await main().findByText('Ҳоло обуначӣ нест')).toBeDefined();
  });

  it('[006-AC16] followers and following have their pages, there is no button next to me', async () => {
    const me = { ...person('anna'), id: anna.id };
    boburs();
    server.answers['GET /users/bobur/followers'] = () => page([me, person('dilshod', 'following')]);
    server.answers['GET /users/bobur/following'] = () => page([person('sabo')]);
    await open('/u/bobur');
    await userEvent.click(await main().findByRole('link', { name: '0 обуначӣ' }));
    expect(address()).toBe('/u/bobur/followers');
    expect(await main().findByRole('button', { name: 'Обуна ҳастед: dilshod' })).toBeDefined();
    expect(main().queryByRole('button', { name: /anna/ })).toBeNull();
    await userEvent.click(main().getByRole('link', { name: 'bobur' }));
    await userEvent.click(await main().findByRole('link', { name: '0 обуна' }));
    expect(await main().findByRole('button', { name: 'Обуна шудан: sabo' })).toBeDefined();
  });

  it('[006-AC16] the list of a private account and of nobody', async () => {
    server.answers['GET /users/closed/followers'] = () => refuse(403, 'PRIVATE_ACCOUNT');
    await open('/u/closed/followers');
    expect(await main().findByText('Ин аккаунт пӯшида аст')).toBeDefined();
    cleanup();
    server.answers['GET /users/nobody/following'] = () => refuse(404, 'NOT_FOUND');
    await open('/u/nobody/following');
    expect(await main().findByText('Саҳифа дастрас нест')).toBeDefined();
  });

  it('[006-AC17] only the owner can remove a follower', async () => {
    let people = [person('bobur')];
    server.answers['GET /users/anna/followers'] = () => page(people);
    server.answers['DELETE /me/followers/bobur'] = () => {
      people = [];
      return done();
    };
    server.answers['GET /users/sabo/followers'] = () => page([person('bobur')]);
    await open('/u/anna/followers');
    await click('Нест кардан: bobur');
    expect(await main().findByText('Ҳоло обуначӣ нест')).toBeDefined();
    cleanup();
    await open('/u/sabo/followers');
    await main().findByRole('button', { name: 'Обуна шудан: bobur' });
    expect(main().queryByRole('button', { name: /Нест кардан/ })).toBeNull();
  });
});

describe('requests', () => {
  let waiting: object[];
  beforeEach(() => {
    waiting = [person('bobur'), person('sabo')];
    server.answers['GET /me/follow-requests'] = () => page(waiting);
    server.answers['GET /me/notifications/count'] = () => Response.json({ total: waiting.length }); // 016: the menu asks here
    const answered = (name: string) => () => {
      waiting = waiting.filter((one) => (one as { id: string }).id !== name);
      return done();
    };
    server.answers['POST /me/follow-requests/bobur/accept'] = answered('bobur');
    server.answers['POST /me/follow-requests/sabo/reject'] = answered('sabo');
  });
  const menuLink = () => within(screen.getByRole('navigation')).getByRole('link', { name: /Огоҳиномаҳо/ });

  it('[006-AC7] [006-AC10] accept and reject, the number in the menu follows and zero is hidden', async () => {
    await open('/notifications');
    await waitFor(() => expect(menuLink().textContent).toContain('2'));
    await userEvent.click(await main().findByRole('link', { name: /Дархостҳои нав: 2/ }));
    expect(address()).toBe('/notifications/requests');

    await click('Қабул: bobur');
    await waitFor(() => expect(main().queryByRole('button', { name: 'Қабул: bobur' })).toBeNull());
    await waitFor(() => expect(menuLink().textContent).toContain('1'));
    await click('Рад: sabo');
    expect(await main().findByText('Ҳоло дархост нест')).toBeDefined();
    await waitFor(() => expect(menuLink().textContent).toBe('Огоҳиномаҳо'));
  });

  it('[006-AC10] more than 99 requests', async () => {
    server.answers['GET /me/notifications/count'] = () => Response.json({ total: 120 });
    await open('/');
    expect(await screen.findByText('99+')).toBeDefined();
  });

  it('[006-AC25] a failed answer keeps the request and shows an error', async () => {
    server.answers['POST /me/follow-requests/bobur/accept'] = noNetwork;
    await open('/notifications/requests');
    await click('Қабул: bobur');
    expect((await main().findByRole('alert')).textContent).toBe('Нашуд. Аз нав кӯшиш кунед.');
    expect(main().getByRole('button', { name: 'Қабул: bobur' })).toBeDefined();
  });
});

describe('private account', () => {
  const toggle = () => main().findByRole('switch', { name: 'Аккаунти пӯшида' });

  it('[006-AC13] the switch shows the stored state and changes it', async () => {
    let isPrivate = false;
    server.answers['GET /me/privacy'] = () => Response.json({ isPrivate });
    server.answers['PUT /me/privacy'] = () => Response.json({ isPrivate: (isPrivate = true) });
    await open('/settings/account');
    await waitFor(async () => expect(await toggle()).toHaveProperty('disabled', false));
    expect((await toggle()).getAttribute('aria-checked')).toBe('false');
    await userEvent.click(await toggle());
    await waitFor(async () => expect((await toggle()).getAttribute('aria-checked')).toBe('true'));
    expect(server.sent).toEqual([{ what: 'PUT /me/privacy', body: { isPrivate: true } }]);
    cleanup();
    await open('/settings/account');
    await waitFor(async () => expect((await toggle()).getAttribute('aria-checked')).toBe('true'));
  });

  it('[006-AC30] the switch is also in the profile form and does not wait for "Save"', async () => {
    let isPrivate = false;
    server.answers['GET /me/privacy'] = () => Response.json({ isPrivate });
    server.answers['PUT /me/privacy'] = () => Response.json({ isPrivate: (isPrivate = true) });
    await open('/settings/profile');
    await waitFor(async () => expect(await toggle()).toHaveProperty('disabled', false));
    await userEvent.click(await toggle());
    await waitFor(async () => expect((await toggle()).getAttribute('aria-checked')).toBe('true'));
    expect(server.sent).toEqual([{ what: 'PUT /me/privacy', body: { isPrivate: true } }]);
  });

  it.each([['tg', 'Танзимоти аккаунт', 'Бештар'], ['ru', 'Настройки аккаунта', 'Ещё'], ['en', 'Account settings', 'More']])(
    '[006-AC31] the line of the menu and the title of the page in %s', async (language, name, more) => {
      localStorage.setItem('lahza.lang', language);
      await open('/');
      await userEvent.click(await screen.findByRole('button', { name: more }));
      await userEvent.click(screen.getByRole('link', { name }));
      expect(await main().findByRole('heading', { name, level: 1 })).toBeDefined();
      expect(await main().findByRole('switch')).toBeDefined();
    });

  it('[006-AC32] a lock stands in my profile only while my account is private', async () => {
    let isPrivate = true;
    server.answers['GET /users/anna'] = () => Response.json({ profile: profileOf(anna, { isPrivate }) });
    await open('/u/anna');
    expect(await main().findByRole('img', { name: 'Аккаунти пӯшида' })).toBeDefined();
    cleanup();
    isPrivate = false;
    await open('/u/anna');
    await main().findByRole('heading', { name: 'anna' });
    expect(main().queryByRole('img', { name: 'Аккаунти пӯшида' })).toBeNull();
  });

  it('[006-AC32] the private profile of another person has no lock', async () => {
    server.answers['GET /users/bobur'] = () => Response.json({ profile: profileOf(anna, { id: '2', username: 'bobur', isMe: false, isPrivate: true, canViewContent: false }) });
    await open('/u/bobur');
    await main().findByRole('heading', { name: 'bobur' });
    expect(main().queryByRole('img', { name: 'Аккаунти пӯшида' })).toBeNull();
  });

  it('[006-AC25] a failed change keeps the old state and shows an error', async () => {
    server.answers['PUT /me/privacy'] = noNetwork;
    await open('/settings/account');
    await waitFor(async () => expect(await toggle()).toHaveProperty('disabled', false));
    await userEvent.click(await toggle());
    expect((await main().findByRole('alert')).textContent).toBe('Нашуд. Аз нав кӯшиш кунед.');
    expect((await toggle()).getAttribute('aria-checked')).toBe('false');
  });

  it.each([['ru', 'Закрытый аккаунт'], ['en', 'Private account']])('[006-AC27] the switch in %s', async (language, name) => {
    localStorage.setItem('lahza.lang', language);
    await open('/settings/account');
    expect(await main().findByRole('switch', { name })).toBeDefined();
  });
});
