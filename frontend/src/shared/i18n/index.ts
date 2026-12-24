// Translations of the site. The texts are in locales/<language>/<feature>.json.
import { createInstance, type i18n, type Resource } from 'i18next';
import { initReactI18next } from 'react-i18next';
import { readPreference, writePreference } from '../lib/preferences';

export const languages = ['tg', 'ru', 'en'] as const;
const STORAGE_KEY = 'lahza.lang';

// Next.js finds all the files itself. A new feature only adds its own files.
const files = import.meta.glob<Record<string, unknown>>('../../locales/*/*.json', { eager: true, import: 'default' });

/** All texts. Example: resources.tg.shell is locales/tg/shell.json */
export const resources: Resource = {};

for (const [path, texts] of Object.entries(files)) {
  const parts = path.replace('.json', '').split('/'); // [..., 'locales', 'tg', 'shell']
  const feature = parts.pop()!;
  const language = parts.pop()!;
  resources[language] = { ...resources[language], [feature]: texts };
}

export function createI18n(): i18n {
  const i18n = createInstance();

  // Tell the browser the language of the page: <html lang="tg">
  i18n.on('languageChanged', (language) => {
    document.documentElement.lang = language;
  });

  void i18n.use(initReactI18next).init({
    resources,
    lng: readPreference(STORAGE_KEY, languages, 'tg'), // the first visit is in Tajik
    fallbackLng: 'tg',
    defaultNS: 'shell',
    initAsync: false,
    interpolation: { escapeValue: false }, // React already makes the text safe
  });

  // This comes after init, so only the visitor's own choice is saved.
  i18n.on('languageChanged', (language) => writePreference(STORAGE_KEY, language));

  return i18n;
}
