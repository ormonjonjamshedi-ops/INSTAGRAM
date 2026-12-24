// Light and dark theme. The colours themselves are in styles/theme.css.
import { readPreference, writePreference } from '../lib/preferences';

export const themes = ['light', 'dark'] as const;
export type Theme = (typeof themes)[number]; // 'light' | 'dark'

const STORAGE_KEY = 'lahza.theme';

/** Runs once when the site opens. The first visit is always light. */
export function initTheme(): void {
  showTheme(readPreference(STORAGE_KEY, themes, 'light'));
}

export function getTheme(): Theme {
  return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
}

/** Changes the theme and remembers it. */
export function setTheme(theme: Theme): void {
  showTheme(theme);
  writePreference(STORAGE_KEY, theme);
}

// Writes <html data-theme="dark">, and theme.css changes the colours.
function showTheme(theme: Theme): void {
  document.documentElement.dataset.theme = theme;
}
