import { afterEach, describe, expect, it, vi } from 'vitest';
import { getTheme, initTheme, setTheme } from './theme';

const applied = () => document.documentElement.dataset.theme;

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
  delete document.documentElement.dataset.theme;
});

describe('theme', () => {
  it('[001-AC18] first visit is light even when the system is dark', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    initTheme();
    expect(applied()).toBe('light');
  });

  it('[001-AC19] switching theme updates the page', () => {
    initTheme();
    setTheme('dark');
    expect(applied()).toBe('dark');
    setTheme('light');
    expect(applied()).toBe('light');
  });

  it('[001-AC20] theme is restored', () => {
    setTheme('dark');
    delete document.documentElement.dataset.theme;
    initTheme();
    expect(applied()).toBe('dark');
  });

  it('[001-AC22] blocked storage falls back and keeps the choice until close', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked'); });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked'); });
    initTheme();
    expect(applied()).toBe('light');
    setTheme('dark');
    expect(getTheme()).toBe('dark');
  });

  it('[001-AC35] corrupt choice falls back and is overwritten by the next choice', () => {
    localStorage.setItem('lahza.theme', 'pink');
    initTheme();
    expect(applied()).toBe('light');
    setTheme('dark');
    expect(localStorage.getItem('lahza.theme')).toBe('dark');
  });
});
