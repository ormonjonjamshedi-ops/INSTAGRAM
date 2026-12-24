import { afterEach, expect, it, vi } from 'vitest';
import { act, cleanup, screen } from '@testing-library/react';
import { hydrateRoot, type Root } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { useTranslation } from 'react-i18next';
import { Providers } from './providers';

function Home() {
  const { t } = useTranslation('shell');
  return <p>{t('menu.home')}</p>;
}

let root: Root | undefined;

afterEach(() => {
  act(() => root?.unmount());
  cleanup();
  document.body.innerHTML = '';
  localStorage.clear();
  vi.restoreAllMocks();
});

it('[025-AC7] the first screen is the same on the server and in the browser', async () => {
  localStorage.setItem('lahza.lang', 'ru');
  localStorage.setItem('lahza.theme', 'dark');
  const site = <Providers><Home /></Providers>;
  const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
  const onRecoverableError = vi.fn(); // React calls it when the two screens are different

  // The server does not know the visitor's choice, so it draws only the logo.
  const box = document.body.appendChild(document.createElement('div'));
  box.innerHTML = renderToString(site);
  expect(screen.getByRole('img', { name: 'Lahza' })).toBeDefined();
  expect(screen.queryByText('Асосӣ')).toBeNull();

  await act(async () => {
    root = hydrateRoot(box, site, { onRecoverableError });
  });
  expect(screen.getByText('Главная')).toBeDefined();
  expect(document.documentElement.dataset.theme).toBe('dark');
  expect(document.documentElement.lang).toBe('ru');
  expect(onRecoverableError).not.toHaveBeenCalled();
  expect(errors).not.toHaveBeenCalled();
});
