import { createInstance, type i18n, type Resource } from 'i18next';
import { initReactI18next } from 'react-i18next';
import { readPreference, writePreference } from '../lib/preferences';

export const languages = ['tg', 'ru', 'en'] as const;
const KEY = 'lahza.lang';

// Every locales/<language>/<feature>.json is picked up: a new feature only adds its files.
const files = import.meta.glob<Record<string, unknown>>('../../locales/*/*.json', { eager: true, import: 'default' });

export const resources: Resource = {};
for (const [path, messages] of Object.entries(files)) {
  const [language, namespace] = path.replace('.json', '').split('/').slice(-2) as [string, string];
  (resources[language] ??= {})[namespace] = messages;
}

export function createI18n(): i18n {
  const instance = createInstance();
  instance.on('languageChanged', (language) => {
    document.documentElement.lang = language;
  });
  void instance.use(initReactI18next).init({
    resources,
    lng: readPreference(KEY, languages, 'tg'),
    fallbackLng: 'tg',
    defaultNS: 'shell',
    initAsync: false,
    interpolation: { escapeValue: false },
  });
  // Only a choice made by the visitor is saved, not the default.
  instance.on('languageChanged', (language) => writePreference(KEY, language));
  return instance;
}
