import { Menu } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { languages } from '../shared/i18n';
import { getTheme, setTheme, themes, type Theme } from '../shared/theme/theme';
import { itemStyle } from './item-style';

const choice = 'cursor-pointer rounded-md border border-border px-3 py-1 aria-pressed:border-accent aria-pressed:text-accent';

export function MoreMenu() {
  const { t, i18n } = useTranslation('shell');
  const [open, setOpen] = useState(false);
  const [theme, setChosen] = useState<Theme>(getTheme);
  const chooseTheme = (next: Theme) => {
    setTheme(next);
    setChosen(next);
  };

  return (
    <div className="relative" onKeyDown={(e) => e.key === 'Escape' && setOpen(false)}>
      <button type="button" className={itemStyle} aria-expanded={open} aria-label={t('menu.more')} onClick={() => setOpen(!open)}>
        <Menu aria-hidden />
        <span className="hidden xl:inline">{t('menu.more')}</span>
      </button>
      {open && (
        <div className="absolute right-0 bottom-full z-10 mb-2 w-56 rounded-xl border border-border bg-bg p-3 md:right-auto md:left-0">
          <p className="mb-2 text-sm text-muted">{t('language.title')}</p>
          <div className="mb-3 flex flex-wrap gap-2">
            {languages.map((language) => (
              <button key={language} type="button" className={choice} aria-pressed={i18n.language === language}
                onClick={() => void i18n.changeLanguage(language)}>
                {t(`language.${language}`)}
              </button>
            ))}
          </div>
          <p className="mb-2 text-sm text-muted">{t('theme.title')}</p>
          <div className="flex gap-2">
            {themes.map((option) => (
              <button key={option} type="button" className={choice} aria-pressed={theme === option} onClick={() => chooseTheme(option)}>
                {t(`theme.${option}`)}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
