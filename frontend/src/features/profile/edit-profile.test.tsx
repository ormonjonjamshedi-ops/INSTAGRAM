import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { anna, noNetwork, refuse, startFakeServer } from '../../test/fake-server';
import { address, openSite } from '../../test/open-site';

let server: ReturnType<typeof startFakeServer>;
beforeEach(() => {
  server = startFakeServer({ ...anna, bio: 'old', birthDate: '2000-01-02' });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
});
const input = (label: string) => screen.getByLabelText<HTMLInputElement>(label);
const save = () => userEvent.click(screen.getByRole('button', { name: 'Сабт кардан' }));
const change = (label: string, value: string) => fireEvent.change(input(label), { target: { value } });
const hint = (label: string) => document.getElementById(input(label).getAttribute('aria-describedby') ?? '')?.textContent;
async function open() {
  openSite('/settings/profile');
  await screen.findByRole('button', { name: 'Сабт кардан' });
}

describe('edit profile', () => {
  it('[003-AC7] [003-AC11] saves all fields and opens the profile with the new link', async () => {
    await open();
    expect([input('Номи пурра').value, input('Username').value, input('Bio').value, input('Санаи таваллуд').value, input('Телефон').value])
      .toEqual(['Anna Karimova', 'anna', 'old', '2000-01-02', '+992901234567']);
    change('Номи пурра', 'Anna New');
    change('Username', 'anna.new');
    change('Bio', 'Салом');
    change('Санаи таваллуд', '2001-03-04');
    change('Телефон', '+992922222222');
    await save();
    await waitFor(() => expect(address()).toBe('/u/anna.new'));
    expect(server.sent.at(-1)).toEqual({ what: 'PATCH /me', body: {
      fullName: 'Anna New', username: 'anna.new', bio: 'Салом', birthDate: '2001-03-04', phone: '+992922222222', phoneVisible: false,
    } });
    expect(await within(screen.getByRole('main')).findByText('Anna New')).toBeDefined();
    expect(within(screen.getByRole('complementary')).getByText('anna.new')).toBeDefined();
    expect(within(screen.getByRole('navigation')).getByRole('link', { name: 'Профил' }).getAttribute('href')).toBe('/u/anna.new');
  });

  it('[003-AC8] [003-AC9] every error is next to its field and the text stays', async () => {
    server.answers['PATCH /me'] = () => refuse(409, 'CONFLICT', {
      fullName: 'REQUIRED', username: 'USERNAME_TAKEN', phone: 'PHONE_TAKEN', bio: 'TOO_LONG', birthDate: 'IN_FUTURE' });
    await open();
    change('Bio', 'new text');
    await save();
    await screen.findByText('Ин username банд аст');
    expect(['Номи пурра', 'Username', 'Телефон', 'Bio', 'Санаи таваллуд'].map(hint)).toEqual([
      'Ин майдонро пур кунед', 'Ин username банд аст', 'Ин телефон банд аст', 'То 150 аломат', 'Сана дар оянда буда наметавонад']);
    expect(input('Bio').value).toBe('new text');
    expect(address()).toBe('/settings/profile');
  });

  it('[003-AC8] the reserved name is explained', async () => {
    server.answers['PATCH /me'] = () => refuse(400, 'VALIDATION_ERROR', { username: 'NOT_ALLOWED' });
    await open();
    await save();
    expect(await screen.findByText('Ин username-ро гирифтан мумкин нест')).toBeDefined();
  });

  it('[003-AC8] a half-written date is an error and does not remove the birthday', async () => {
    await open();
    change('Санаи таваллуд', '');
    // The browser gives an empty text for a half-written date and says "badInput".
    Object.defineProperty(input('Санаи таваллуд'), 'validity', { value: { badInput: true } });
    await save();
    await waitFor(() => expect(hint('Санаи таваллуд')).toBe('Ин қимат нодуруст аст'));
    expect(server.sent).toEqual([]);
  });

  it('[003-AC10] empty bio and birthday are removed', async () => {
    await open();
    change('Bio', '');
    change('Санаи таваллуд', '');
    await save();
    await waitFor(() => expect(server.sent[0]?.body).toMatchObject({ bio: '', birthDate: null }));
  });

  it('[003-AC12] the email can only be read and is not sent', async () => {
    await open();
    expect(input('Email').value).toBe('anna@example.com');
    expect(input('Email').readOnly).toBe(true);
    await save();
    await waitFor(() => expect(server.sent).toHaveLength(1));
    expect(server.sent[0]!.body).not.toHaveProperty('email');
  });

  it('[003-AC13] [003-AC14] one switch shows the phone, at first it is off', async () => {
    await open();
    const button = screen.getByRole<HTMLInputElement>('switch', { name: 'Телефонро дар профил нишон додан' });
    expect(button.checked).toBe(false);
    await userEvent.click(button);
    await save();
    await waitFor(() => expect(server.sent[0]?.body).toMatchObject({ phoneVisible: true }));
  });

  it('[003-AC7] a late answer does not take me away from another page', async () => {
    let finish: (response: Response) => void = () => {};
    server.answers['PATCH /me'] = () => new Promise((resolve) => { finish = resolve; });
    await open();
    await save();
    await userEvent.click(within(screen.getByRole('navigation')).getByRole('link', { name: 'Ҷустуҷӯ' }));
    finish(Response.json({ user: { ...server.me, username: 'late' } }));
    await within(screen.getByRole('complementary')).findByText('late');
    await new Promise((done) => setTimeout(done, 50));
    expect(address()).toBe('/search');
  });

  it('[003-AC28] no connection: an error, the text stays, nothing looks saved', async () => {
    server.answers['PATCH /me'] = noNetwork;
    await open();
    change('Bio', 'new text');
    await save();
    expect((await screen.findByRole('alert')).textContent).toBe('Сервер ҷавоб намедиҳад. Аз нав кӯшиш кунед.');
    expect(input('Bio').value).toBe('new text');
    expect(address()).toBe('/settings/profile');
  });
});
