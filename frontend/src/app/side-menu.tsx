// The menu of the site.
// Computer: a column on the left. Phone: the name on top and the icons at the bottom.
import { useTranslation } from 'react-i18next';
import { NavLink } from 'react-router';
import { APP_NAME } from './brand';
import { iconStyle, itemStyle } from './item-style';
import { menuItems, type MenuItem } from './menu';
import { MoreMenu } from './more-menu';

export function SideMenu() {
  const visibleItems = menuItems.filter((item) => item.enabled);

  return (
    <nav className="sticky top-0 z-10 shrink-0 border-b border-border bg-bg md:flex md:h-dvh md:w-18 md:flex-col md:border-r md:border-b-0 md:p-3 xl:w-61">
      <span className="block py-2.5 text-center text-xl font-bold tracking-tight md:pt-5 md:pb-8 md:text-base xl:px-3 xl:text-left xl:text-2xl">
        {APP_NAME}
      </span>

      <ul className="fixed inset-x-0 bottom-0 flex justify-around border-t border-border bg-bg pb-[env(safe-area-inset-bottom)] md:static md:flex-1 md:flex-col md:justify-start md:gap-2 md:border-0 md:pb-0">
        {visibleItems.map((item) => (
          <li key={item.key} className={item.key === 'more' ? 'md:mt-auto' : ''}>
            {item.key === 'more' ? <MoreMenu /> : <MenuLink item={item} />}
          </li>
        ))}
      </ul>
    </nav>
  );
}

function MenuLink({ item }: { item: MenuItem }) {
  const { t } = useTranslation('shell');
  const Icon = item.icon;
  const name = t(`menu.${item.key}`);

  return (
    <NavLink to={item.to ?? '/'} end aria-label={name} title={name} className={itemStyle}>
      {/* The page that is open now has a thicker icon and bold text. */}
      {({ isActive }) => (
        <>
          <Icon aria-hidden className={iconStyle} strokeWidth={isActive ? 2.75 : 2} />
          <span className={`hidden xl:inline ${isActive ? 'font-bold' : ''}`}>{name}</span>
        </>
      )}
    </NavLink>
  );
}
