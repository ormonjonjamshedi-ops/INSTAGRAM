import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen } from '@testing-library/react';
import { I18nextProvider, useTranslation } from 'react-i18next';
import { createI18n } from './index';

function Home() {
  const { t } = useTranslation('shell');
  return <p>{t('menu.home')}</p>;
}
const open = () => {
  const i18n = createI18n();
  render(
    <I18nextProvider i18n={i18n}>
      <Home />
    </I18nextProvider>,
  );
  return i18n;
};

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  localStorage.clear();
});

describe('language', () => {
  it('[001-AC14] first visit is Tajik', () => {
    open();
    expect(screen.getByText('Асосӣ')).toBeDefined();
    expect(document.documentElement.lang).toBe('tg');
  });

  it('[001-AC15] switching language updates visible text', async () => {
    const i18n = open();
    await act(() => i18n.changeLanguage('ru'));
    expect(screen.getByText('Главная')).toBeDefined();
    await act(() => i18n.changeLanguage('en'));
    expect(screen.getByText('Home')).toBeDefined();
  });

  it('[001-AC16] language is restored', async () => {
    await open().changeLanguage('ru');
    cleanup();
    open();
    expect(screen.getByText('Главная')).toBeDefined();
  });

  it('[001-AC22] blocked storage falls back and keeps the choice until close', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked'); });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked'); });
    const i18n = open();
    expect(screen.getByText('Асосӣ')).toBeDefined();
    await act(() => i18n.changeLanguage('en'));
    expect(screen.getByText('Home')).toBeDefined();
  });

  it('[001-AC35] corrupt choice falls back and is overwritten by the next choice', async () => {
    localStorage.setItem('lahza.lang', '%%%');
    const i18n = open();
    expect(screen.getByText('Асосӣ')).toBeDefined();
    await act(() => i18n.changeLanguage('ru'));
    expect(localStorage.getItem('lahza.lang')).toBe('ru');
  });
});
