import { afterEach, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { I18nextProvider } from 'react-i18next';
import { MemoryRouter } from 'react-router';
import { createI18n } from '../shared/i18n';
import { MoreMenu } from './more-menu';

const isOpen = () => screen.queryByRole('button', { name: 'English' }) !== null;

afterEach(() => {
  cleanup();
  localStorage.clear();
});

it('[001-AC4] More closes on a click outside and on Escape', async () => {
  render(
    <I18nextProvider i18n={createI18n()}>
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter>
          <MoreMenu />
        </MemoryRouter>
      </QueryClientProvider>
    </I18nextProvider>,
  );
  const more = screen.getByRole('button', { name: 'Бештар' });

  await userEvent.click(more);
  expect(isOpen()).toBe(true);
  await userEvent.click(screen.getByTestId('more-backdrop'));
  expect(isOpen()).toBe(false);

  await userEvent.click(more);
  await userEvent.keyboard('{Escape}');
  expect(isOpen()).toBe(false);
});
