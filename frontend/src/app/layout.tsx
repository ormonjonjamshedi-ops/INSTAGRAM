import { useTranslation } from 'react-i18next';
import { NavLink, Outlet } from 'react-router';
import { ServerStatusBanner } from '../shared/server-status/server-status-banner';
import { APP_NAME } from './brand';
import { itemStyle } from './item-style';
import { menuItems } from './menu';
import { MoreMenu } from './more-menu';
import { Suggestions } from './suggestions';

export function Layout() {
  const { t } = useTranslation('shell');
  return (
    <div className="flex min-h-dvh flex-col md:flex-row">
      {/* Below 768 px the list sticks to the bottom and the name stays on top. */}
      <nav className="flex shrink-0 flex-col border-border md:sticky md:top-0 md:h-dvh md:w-20 md:border-r md:p-3 xl:w-60">
        <span className="border-b border-border p-3 text-center text-lg font-bold md:mb-4 md:border-0 md:px-0 xl:text-left xl:text-2xl">
          {APP_NAME}
        </span>
        <ul className="fixed inset-x-0 bottom-0 z-10 flex justify-around border-t border-border bg-bg p-1 md:static md:flex-1 md:flex-col md:justify-start md:gap-1 md:border-0 md:p-0">
          {menuItems
            .filter((item) => item.enabled)
            .map(({ key, to, icon: Icon }) => (
              <li key={key} className={key === 'more' ? 'md:mt-auto' : ''}>
                {key === 'more' ? (
                  <MoreMenu />
                ) : (
                  <NavLink to={to!} end aria-label={t(`menu.${key}`)} className={({ isActive }) => `${itemStyle} ${isActive ? 'font-bold' : ''}`}>
                    <Icon aria-hidden />
                    <span className="hidden xl:inline">{t(`menu.${key}`)}</span>
                  </NavLink>
                )}
              </li>
            ))}
        </ul>
      </nav>
      <main className="min-w-0 flex-1 px-4 pt-4 pb-24 md:pb-4">
        <div className="mx-auto max-w-xl">
          <ServerStatusBanner />
          <Outlet />
        </div>
      </main>
      <Suggestions />
    </div>
  );
}
