import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { address, openSite as open } from '../../test/open-site';
import { safeNext } from './next-path';

const user = { id: '1', fullName: 'Anna', username: 'anna', email: 'anna@example.com', phone: '+992901234567' };
const error = (status: number, code: string, fields?: Record<string, string>) =>
  Response.json({ error: { code, fields } }, { status });

let isLoggedIn: boolean;
let answers: Record<string, () => Response | Promise<Response>>;
let sent: { url: string; body: unknown }[];

beforeEach(() => {
  isLoggedIn = false;
  sent = [];
  const enter = (status: number) => () => {
    isLoggedIn = true;
    return Response.json({ user }, { status });
  };
  answers = {
    '/api/health': () => Response.json({ status: 'ok', database: 'ok' }),
    '/api/auth/options': () => Response.json({ emailCode: false }),
    '/api/me': () => (isLoggedIn ? Response.json({ user }) : error(401, 'UNAUTHENTICATED')),
    '/api/auth/reset': () => Response.json({ enabled: true }),
    '/api/auth/login': enter(200),
    '/api/auth/register': enter(201),
    '/api/auth/logout': () => {
      isLoggedIn = false;
      return new Response(null, { status: 204 });
    },
    '/api/auth/password': () => new Response(null, { status: 204 }),
  };
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    if (url === '/api/live/ticket') return new Promise(() => {}); // the live connection has its own tests
    if (init?.method === 'POST') sent.push({ url, body: init.body ? JSON.parse(String(init.body)) : undefined });
    return answers[url]!();
  });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
});

const type = async (label: string, text: string) => userEvent.type(await screen.findByLabelText(label), text);
const press = async (name: string) => userEvent.click(await screen.findByRole('button', { name }));
const valueOf = (label: string) => screen.getByLabelText<HTMLInputElement>(label).value;

async function logIn() {
  await type('Email', 'anna@example.com');
  await type('Парол', 'first-password');
  await press('Даромадан');
}

describe('guest', () => {
  it('[002-AC14] guest sees login and then the requested page', async () => {
    open('/settings/account?from=link');
    await screen.findByRole('button', { name: 'Даромадан' });
    expect(address()).toBe('/login?next=%2Fsettings%2Faccount%3Ffrom%3Dlink');
    expect(screen.queryByRole('navigation')).toBeNull();
    await logIn();
    await waitFor(() => expect(address()).toBe('/settings/account?from=link'));
  });

  it('[002-AC14] the requested page also opens after registration', async () => {
    open('/settings/account');
    await userEvent.click(await screen.findByRole('link', { name: 'Бақайдгирӣ' }));
    await press('Сохтани аккаунт');
    await userEvent.click(await screen.findByRole('button', { name: 'Гузаштан' })); // the photo (003)
    await userEvent.click(await screen.findByRole('button', { name: 'Давом' })); // friends (003)
    await waitFor(() => expect(address()).toBe('/settings/account'));
  });

  it('[002-AC15] outside address is ignored', () => {
    for (const bad of ['https://evil.example', '//evil.example', '/\\evil.example', '/\t/evil.example', '/..//evil.example', 'evil', 'javascript:alert(1)', '', null]) {
      expect(safeNext(bad)).toBe('/');
    }
    expect(safeNext('/p/1?a=2#b')).toBe('/p/1?a=2#b');
  });

  it('[002-AC16] logged-in user leaves login and register', async () => {
    isLoggedIn = true;
    for (const path of ['/login', '/register']) {
      open(path);
      await waitFor(() => expect(address()).toBe('/'));
      cleanup();
    }
  });
});

describe('login page', () => {
  it('[002-AC6] login with email and password', async () => {
    open('/login');
    await logIn();
    expect(await screen.findByRole('navigation')).toBeDefined();
    expect(address()).toBe('/');
    expect(sent).toEqual([{ url: '/api/auth/login', body: { email: 'anna@example.com', password: 'first-password' } }]);
  });

  it('[002-AC6] the eye shows and hides the password without sending the form', async () => {
    open('/login');
    await type('Парол', 'first-password');
    const input = screen.getByLabelText<HTMLInputElement>('Парол');
    expect(input.type).toBe('password');
    await press('Нишон додани парол');
    expect(input.type).toBe('text');
    expect(input.value).toBe('first-password');
    await press('Пинҳон кардани парол');
    expect(input.type).toBe('password');
    expect(sent).toEqual([]);
  });

  it.each([
    [401, 'INVALID_CREDENTIALS', 'Email ё парол нодуруст аст'],
    [423, 'ACCOUNT_LOCKED', 'Баъди 5 хато аккаунт баста шуд. Баъди 15 дақиқа аз нав кӯшиш кунед.'],
    [403, 'ACCOUNT_BANNED', 'Аккаунти шумо манъ шудааст. Даромадан мумкин нест.'],
  ])('[002-AC7] [002-AC10] [017-AC22] answer %i is explained', async (status, code, text) => {
    answers['/api/auth/login'] = () => error(status, code);
    open('/login');
    await logIn();
    expect((await screen.findByRole('alert')).textContent).toBe(text);
  });

  it('[002-AC17] failed sending keeps the text and shows an error', async () => {
    const failures = [
      () => Promise.reject(new TypeError('no network')),
      () => new Response('<html>Bad gateway</html>', { status: 502 }),
    ];
    for (const failure of failures) {
      answers['/api/auth/login'] = failure;
      open('/login');
      await logIn();
      expect((await screen.findByRole('alert')).textContent).toBe('Сервер ҷавоб намедиҳад. Аз нав кӯшиш кунед.');
      expect(valueOf('Email')).toBe('anna@example.com');
      expect(valueOf('Парол')).toBe('first-password');
      cleanup();
    }
  });

  it.each([
    ['/login', '/api/auth/login', 'Даромадан'],
    ['/register', '/api/auth/register', 'Сохтани аккаунт'],
  ])('[002-AC17] %s without network keeps the text and shows an error', async (page, address, button) => {
    answers[address] = () => Promise.reject(new TypeError('no network'));
    open(page);
    await type('Email', 'anna@example.com');
    window.dispatchEvent(new Event('offline')); // the browser says: the network is gone
    try {
      await press(button);
      expect((await screen.findByRole('alert')).textContent).toBe('Сервер ҷавоб намедиҳад. Аз нав кӯшиш кунед.');
      expect(valueOf('Email')).toBe('anna@example.com');
    } finally {
      window.dispatchEvent(new Event('online'));
    }
  });

  it('[002-AC17] the page is open while the server is silent', async () => {
    answers['/api/health'] = answers['/api/me'] = () => new Promise(() => {});
    open('/login');
    expect(await screen.findByLabelText('Email')).toBeDefined();
    expect(await screen.findByText('Сервер бедор мешавад', {}, { timeout: 4000 })).toBeDefined();
  });

  it('[002-AC20] login page in three languages', async () => {
    answers['/api/auth/login'] = () => error(401, 'INVALID_CREDENTIALS');
    open('/login');
    await logIn();
    await press('Русский');
    expect(screen.getByRole('button', { name: 'Войти' })).toBeDefined();
    expect(screen.getByRole('alert').textContent).toBe('Неверный email или пароль');
    await press('English');
    expect(screen.getByRole('button', { name: 'Log in' })).toBeDefined();
    expect(screen.getByRole('alert').textContent).toBe('Wrong email or password');
  });
});

describe('registration page', () => {
  it('[002-AC1] registration sends the five fields and opens the site', async () => {
    open('/register');
    await type('Номи пурра', 'Anna');
    await type('Username', 'anna');
    await type('Телефон', '+992901234567');
    await type('Email', 'anna@example.com');
    await type('Парол', 'first-password');
    await press('Сохтани аккаунт');
    expect(await screen.findByRole('heading', { name: 'Сурати профил' })).toBeDefined(); // the first step (003)
    const { fullName, username, phone, email } = user;
    expect(sent[0]).toEqual({ url: '/api/auth/register', body: { fullName, username, phone, email, password: 'first-password' } });
  });

  it('[002-AC2] [002-AC5] each error is next to its own field', async () => {
    answers['/api/auth/register'] = () =>
      error(409, 'CONFLICT', { username: 'USERNAME_TAKEN', phone: 'INVALID', password: 'TOO_SHORT', fullName: 'REQUIRED' });
    open('/register');
    await type('Username', 'anna');
    await press('Сохтани аккаунт');
    await screen.findByText('Ин username банд аст');
    const hint = (label: string) => {
      const input = screen.getByLabelText(label);
      return document.getElementById(input.getAttribute('aria-describedby') ?? '')?.textContent;
    };
    expect(hint('Username')).toBe('Ин username банд аст');
    expect(hint('Телефон')).toBe('Рақамро бо + ва рамзи кишвар нависед, 8–15 рақам');
    expect(hint('Парол')).toBe('Ақаллан 8 аломат');
    expect(hint('Номи пурра')).toBe('Ин майдонро пур кунед');
    expect(hint('Email')).toBeUndefined();
    expect(valueOf('Username')).toBe('anna');
  });
});

describe('account', () => {
  beforeEach(() => {
    isLoggedIn = true;
  });

  it('[002-AC9] logout opens the login page', async () => {
    open('/settings/account');
    await press('Бештар');
    await press('Баромадан');
    expect(await screen.findByRole('button', { name: 'Даромадан' })).toBeDefined();
    expect(address()).toBe('/login');
    expect(screen.queryByRole('navigation')).toBeNull();
  });

  it('[025-AC5] after logout the Back button remembers the page again', async () => {
    open('/reels');
    await userEvent.click(await screen.findByRole('link', { name: 'Профил' }));
    await press('Бештар');
    await press('Баромадан');
    await waitFor(() => expect(address()).toBe('/login'));
    window.history.back();
    await waitFor(() => expect(address()).toBe('/login?next=%2Freels'));
  });

  it('[025-AC5] the logo is on the screen while another page opens', async () => {
    isLoggedIn = false;
    const stay = vi.spyOn(window.history, 'replaceState');
    open('/reels');
    stay.mockImplementation(() => {}); // a slow connection: the login page has not come yet
    expect(await screen.findByRole('img', { name: 'Lahza' })).toBeDefined();
    await waitFor(() => expect(stay).toHaveBeenCalledWith(null, '', '/login?next=%2Freels'));
    expect(screen.getByRole('img', { name: 'Lahza' })).toBeDefined();
  });

  it('[002-AC12] the password page is in More and confirms the change', async () => {
    open('/');
    await press('Бештар');
    await userEvent.click(screen.getByRole('link', { name: 'Танзимоти аккаунт' }));
    await type('Пароли ҳозира', 'first-password');
    await type('Пароли нав', 'second-password');
    await press('Иваз кардан');
    expect(await within(screen.getByRole('main')).findByText('Парол иваз шуд')).toBeDefined();
    expect(sent[0]?.body).toEqual({ currentPassword: 'first-password', newPassword: 'second-password' });
    expect(valueOf('Пароли нав')).toBe('');
  });

  it('[002-AC13] wrong old password is shown next to its field', async () => {
    answers['/api/auth/password'] = () => error(400, 'VALIDATION_ERROR', { currentPassword: 'WRONG_PASSWORD' });
    open('/settings/account');
    await type('Пароли ҳозира', 'wrong');
    await press('Иваз кардан');
    expect(await screen.findByText('Пароли ҳозира нодуруст аст')).toBeDefined();
  });

  it('[002-AC8] when the session ends, the next request opens login', async () => {
    open('/settings/account');
    await screen.findByLabelText('Пароли нав');
    isLoggedIn = false;
    answers['/api/auth/password'] = () => error(401, 'UNAUTHENTICATED');
    await press('Иваз кардан');
    await waitFor(() => expect(address()).toBe('/login?next=%2Fsettings%2Faccount'));
  });
});

describe('logo', () => {
  it('[023-AC1] [023-AC6] login and registration show the written logo as the title', async () => {
    for (const path of ['/login', '/register']) {
      open(path);
      const title = await screen.findByRole('heading', { level: 1, name: 'Lahza' });
      const picture = within(title).getByRole('img');
      expect(picture.getAttribute('src')).toContain('logo-wordmark');
      expect(picture.getAttribute('alt')).toBe('Lahza'); // the browser writes it when the picture is missing
      cleanup();
    }
  });

  it('[023-AC2] the waiting screen shows the written logo', () => {
    answers['/api/me'] = () => new Promise(() => {});
    open('/');
    expect(screen.queryByRole('navigation')).toBeNull();
    expect(screen.getByRole('img', { name: 'Lahza' }).getAttribute('src')).toContain('logo-wordmark');
  });
});
