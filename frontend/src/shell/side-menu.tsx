// The menu of the site.
// Computer: a narrow column of icons on the left. With the mouse over it, it opens and shows the names.
// It opens over the page, so the page does not move. Phone: the logo and five icons on top, five icons at the bottom.
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useTranslation } from 'react-i18next';
import { useMe } from '../features/auth/use-me';
import { profilePath } from '../features/profile/use-profile';
import { iconStyle, itemStyle, nameStyle } from './item-style';
import { MenuLogo } from './logo';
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
    // This box keeps the narrow place in the page. On a phone it does nothing.
    <div className="contents md:block md:w-18 md:shrink-0">
      <nav className="group/menu sticky top-0 z-10 flex items-center justify-between border-b border-border bg-bg px-3 transition-[width,box-shadow] duration-200 md:fixed md:inset-y-0 md:left-0 md:w-18 md:flex-col md:items-stretch md:justify-start md:border-b-0 md:p-3 md:hover:w-61 md:hover:shadow-xl md:has-focus-visible:w-61 md:has-focus-visible:shadow-xl md:has-aria-expanded:w-61 md:has-aria-expanded:shadow-xl">
        <MenuLogo />

        <ul className="flex md:min-h-0 md:flex-1 md:flex-col">
          {menuItems.map((item) => (
            <li key={item.key} className={`md:max-h-14 md:flex-1 md:py-1 ${placeOf(item.key)}`}>
              {item.key === 'more' ? <MoreMenu /> : <MenuLink item={item} />}
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}

function MenuLink({ item }: { item: MenuItem }) {
  const { t } = useTranslation('shell');
  const me = useMe();
  const pathname = usePathname().toLowerCase(); // /u/ANNA is the same page as /u/anna
  const Icon = item.icon;
  const address = item.key === 'profile' && me ? profilePath(me.username) : (item.to ?? '/');
  // An inner page also counts: /notifications/requests belongs to the notifications.
  const isActive = pathname === address || (address !== '/' && pathname.startsWith(`${address}/`));

  return (
    <Link href={address} aria-current={isActive ? 'page' : undefined} className={itemStyle}>
      {/* The page that is open now has a filled icon and bold text. */}
      {Icon && <Icon filled={isActive} className={iconStyle} />}
      <span className={`${nameStyle} ${isActive ? 'font-bold' : ''}`}>{t(`menu.${item.key}`)}</span>
    </Link>
  );
}
