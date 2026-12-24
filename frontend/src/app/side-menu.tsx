// The menu of the site.
// Computer: a column on the left. Phone: the name and five icons on top, five icons at the bottom.
import { useTranslation } from 'react-i18next';
import { NavLink } from 'react-router';
import { APP_NAME } from './brand';
import { iconStyle, itemStyle } from './item-style';
import { menuItems, phoneBottom, type MenuItem, type MenuKey } from './menu';
import { MoreMenu } from './more-menu';

// The five places at the bottom of a phone, from left to right.
const phonePlaces = ['left-0', 'left-1/5', 'left-2/5', 'left-3/5', 'left-4/5'];

function placeOf(key: MenuKey): string {
  if (key === 'more') return 'md:mt-auto'; // on a computer it is at the very end
  if (!phoneBottom.includes(key)) return '';
  const place = phonePlaces[phoneBottom.indexOf(key)];
  return `fixed bottom-0 ${place} w-1/5 border-t border-border bg-bg pb-[env(safe-area-inset-bottom)] md:static md:w-auto md:border-0 md:pb-1`;
}

export function SideMenu() {
  return (
    <nav className="sticky top-0 z-10 flex shrink-0 items-center justify-between border-b border-border bg-bg px-3 md:items-stretch md:justify-start md:h-dvh md:w-18 md:flex-col md:border-b-0 md:p-3 xl:w-61">
      <span className="block py-2.5 text-xl font-bold tracking-tight md:pt-4 md:pb-4 md:text-center md:text-base xl:px-3 xl:text-left xl:text-2xl">
        {APP_NAME}
      </span>

      <ul className="flex md:min-h-0 md:flex-1 md:flex-col">
        {menuItems.map((item) => (
          <li key={item.key} className={`md:max-h-14 md:flex-1 md:py-1 ${placeOf(item.key)}`}>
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
    <NavLink to={item.to ?? '/'} end={item.key === 'home'} aria-label={name} title={name} className={itemStyle}>
      {/* The page that is open now has a filled icon and bold text. */}
      {({ isActive }) => (
        <>
          {Icon && <Icon filled={isActive} className={iconStyle} />}
          <span className={`hidden xl:inline ${isActive ? 'font-bold' : ''}`}>{name}</span>
        </>
      )}
    </NavLink>
  );
}
