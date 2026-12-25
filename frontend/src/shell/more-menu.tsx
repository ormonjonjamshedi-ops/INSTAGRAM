// The "More" button. It opens a small window with the language, the theme, the blocked people, the account settings and logout.
import { Ban, Check, LogOut, Moon, Settings, ShieldAlert, Sun } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import Link from 'next/link';
import { useLogout, useMe } from '../features/auth/use-me';
import { languages } from '../shared/i18n';
import { getTheme, setTheme, themes, type Theme } from '../shared/theme/theme';
import { MoreIcon } from '../shared/ui/icons';
import { iconStyle, itemStyle, nameStyle } from './item-style';

const themeIcons = { light: Sun, dark: Moon };

export function MoreMenu() {
  const { t, i18n } = useTranslation(['shell', 'auth', 'form', 'moderation']);
  const me = useMe();
  const logout = useLogout();
  const [isOpen, setIsOpen] = useState(false);
  const [currentTheme, setCurrentTheme] = useState(getTheme);

  function chooseTheme(theme: Theme) {
    setTheme(theme); // changes the page
    setCurrentTheme(theme); // moves the check mark
  }

  function closeOnEscape(key: string) {
    if (key === 'Escape') setIsOpen(false);
  }

  return (
    <div className="relative md:h-full" onKeyDown={(event) => closeOnEscape(event.key)}>
      <button type="button" className={itemStyle} aria-expanded={isOpen}
        onClick={() => setIsOpen(!isOpen)}>
        <MoreIcon filled={isOpen} className={iconStyle} />
        <span className={`${nameStyle} ${isOpen ? 'font-bold' : ''}`}>{t('menu.more')}</span>
      </button>

      {isOpen && (
        <>
          {/* An invisible layer over the whole page: a click on it closes the window. */}
          <div data-testid="more-backdrop" className="fixed inset-0" onClick={() => setIsOpen(false)} />

          <div className="absolute top-full right-0 mt-2 w-64 rounded-2xl border border-border bg-bg p-2 shadow-xl md:top-auto md:right-auto md:bottom-full md:left-0 md:mt-0 md:mb-2">
            <p className="px-3 py-2 text-xs font-semibold text-muted">{t('language.title')}</p>
            {languages.map((language) => (
              <Choice key={language} isChosen={language === i18n.language} onClick={() => void i18n.changeLanguage(language)}>
                {t(`language.${language}`)}
              </Choice>
            ))}

            <hr className="my-2 border-border" />

            <p className="px-3 py-2 text-xs font-semibold text-muted">{t('theme.title')}</p>
            {themes.map((theme) => {
              const Icon = themeIcons[theme];
              return (
                <Choice key={theme} isChosen={theme === currentTheme} onClick={() => chooseTheme(theme)}>
                  <Icon aria-hidden className="size-4.5" />
                  {t(`theme.${theme}`)}
                </Choice>
              );
            })}

            <hr className="my-2 border-border" />

            {me?.isAdmin && (
              <Link href="/admin/reports" className={lineStyle} onClick={() => setIsOpen(false)}>
                <ShieldAlert aria-hidden className="size-4.5" />
                {t('moderation:admin.reports')}
              </Link>
            )}
            <Link href="/settings/blocked" className={lineStyle} onClick={() => setIsOpen(false)}>
              <Ban aria-hidden className="size-4.5" />
              {t('moderation:block.list')}
            </Link>
            <Link href="/settings/account" className={lineStyle} onClick={() => setIsOpen(false)}>
              <Settings aria-hidden className="size-4.5" />
              {t('auth:settings')}
            </Link>
            <button type="button" className={lineStyle} disabled={logout.isPending} onClick={() => logout.mutate()}>
              <LogOut aria-hidden className="size-4.5" />
              {t('auth:logout')}
            </button>
            {logout.isError && <p role="alert" className="px-3 py-2 text-xs">{t('form:errors.NO_ANSWER')}</p>}
          </div>
        </>
      )}
    </div>
  );
}

const lineStyle =
  'flex w-full cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm transition-colors hover:bg-surface';

type ChoiceProps = { isChosen: boolean; onClick: () => void; children: ReactNode };

/** One line of the window. The chosen one has a blue check mark. */
function Choice({ isChosen, onClick, children }: ChoiceProps) {
  return (
    <button type="button" aria-pressed={isChosen} onClick={onClick}
      className={`${lineStyle} ${isChosen ? 'font-semibold' : ''}`}>
      {children}
      {isChosen && <Check aria-hidden className="ml-auto size-4.5 text-accent" />}
    </button>
  );
}
