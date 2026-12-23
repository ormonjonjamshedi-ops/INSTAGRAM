import { readPreference, writePreference } from '../lib/preferences';

export const themes = ['light', 'dark'] as const;
export type Theme = (typeof themes)[number];
const KEY = 'lahza.theme';

const apply = (theme: Theme) => {
  document.documentElement.dataset.theme = theme;
};

export const getTheme = (): Theme => (document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light');

/** Light unless the visitor chose dark: the computer's setting is deliberately ignored (AC18). */
export function initTheme(): void {
  apply(readPreference(KEY, themes, 'light'));
}

export function setTheme(theme: Theme): void {
  apply(theme);
  writePreference(KEY, theme);
}
