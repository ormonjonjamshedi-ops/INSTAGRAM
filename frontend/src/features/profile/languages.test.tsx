import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { anna, refuse, startFakeServer } from '../../test/fake-server';
import { openSite } from '../../test/open-site';

let server: ReturnType<typeof startFakeServer>;
beforeEach(() => {
  server = startFakeServer({ ...anna, avatarUrl: '/api/media/photo' });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  localStorage.clear();
});
/** These letters exist only in Tajik, so a forgotten text is found. English must have no Cyrillic at all. */
const foreign = { ru: /[ӣӯҳҷқғ]/i, en: /[а-яёӣӯҳҷқғ]/i };
const main = () => screen.getByRole('main');

it.each([
  ['ru', '/u/anna', 'Редактировать профиль'],
  ['ru', '/settings/profile', 'Дата рождения'],
  ['ru', '/settings/account', 'Удалить аккаунт'],
  ['en', '/u/anna', 'Edit profile'],
  ['en', '/settings/profile', 'Birthday'],
  ['en', '/settings/account', 'Delete account'],
] as const)('[003-AC27] %s: %s', async (language, path, text) => {
  localStorage.setItem('lahza.lang', language);
  openSite(path);
  expect(await screen.findByText(text)).toBeDefined();
  if (path === '/settings/account') await userEvent.click(screen.getByRole('button', { name: text }));
  expect(main().textContent).not.toMatch(foreign[language]);
});

it.each([
  ['ru', '/welcome/photo', 'Фото профиля'],
  ['ru', '/welcome/friends', 'Пока никого нет'],
  ['en', '/welcome/photo', 'Profile photo'],
  ['en', '/welcome/friends', 'Nobody here yet'],
] as const)('[003-AC27] %s: %s', async (language, path, text) => {
  localStorage.setItem('lahza.lang', language);
  openSite(path);
  expect(await screen.findByText(text)).toBeDefined();
  // The names of the languages at the bottom are always in their own language.
  const texts = main().textContent!.replace('Тоҷикӣ', '').replace('Русский', '');
  expect(texts).not.toMatch(foreign[language]);
});

it.each([
  ['ru', 'Сохранить', ['До 150 символов', 'Дата не может быть в будущем', 'Этот username нельзя занять']],
  ['en', 'Save', ['Up to 150 characters', 'The date cannot be in the future', 'This username cannot be used']],
] as const)('[003-AC27] errors in %s', async (language, button, errors) => {
  localStorage.setItem('lahza.lang', language);
  server.answers['PATCH /me'] = () => refuse(400, 'VALIDATION_ERROR', { bio: 'TOO_LONG', birthDate: 'IN_FUTURE', username: 'NOT_ALLOWED' });
  openSite('/settings/profile');
  await userEvent.click(await screen.findByRole('button', { name: button }));
  for (const text of errors) expect(await screen.findByText(text)).toBeDefined();
});

it.each([
  ['ru', 'Выбрать фото', 'Только JPG, PNG или WebP'],
  ['en', 'Choose a photo', 'Only JPG, PNG or WebP'],
])('[003-AC27] photo error in %s', async (language, label, text) => {
  localStorage.setItem('lahza.lang', language);
  openSite('/settings/profile');
  fireEvent.change(await screen.findByLabelText(label), { target: { files: [new File(['GIF89a'], 'me.png')] } });
  expect((await screen.findByRole('alert')).textContent).toBe(text);
});
