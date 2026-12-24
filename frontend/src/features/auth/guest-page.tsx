import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { languages } from '../../shared/i18n';
import { ServerStatusBanner } from '../../shared/server-status/server-status-banner';
import { LogoName } from '../../shell/logo';

/** A page without the menu: the logo, a form and the languages. For login, registration and the first steps. */
export function GuestPage({ children }: { children: ReactNode }) {
  const { t, i18n } = useTranslation('shell');

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-6 px-4 py-8">
      <div className="w-full max-w-[350px]">
        <ServerStatusBanner />
        <h1 className="mb-8 flex justify-center"><LogoName className="h-18" /></h1>
        {children}
      </div>

      <div className="flex gap-4 text-xs text-muted">
        {languages.map((language) => (
          <button key={language} type="button" aria-pressed={language === i18n.language} onClick={() => void i18n.changeLanguage(language)}
            className={`cursor-pointer hover:underline ${language === i18n.language ? 'font-semibold text-text' : ''}`}>
            {t(`language.${language}`)}
          </button>
        ))}
      </div>
    </main>
  );
}
