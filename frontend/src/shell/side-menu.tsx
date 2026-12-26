// The menu of the site.
// Computer: a narrow column of icons on the left. With the mouse over it, it opens and shows the names.
// It opens over the page, so the page does not move. Phone: the logo and five icons on top, five icons at the bottom.
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useMe } from '../features/auth/use-me';
import { useMessageCounts } from '../features/messages/api';
import { useNewCount } from '../features/notifications/api';
import { profilePath } from '../features/profile/use-profile';
import { CreateMenu } from './create-menu';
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
              {item.key === 'more' && <MoreMenu />}
              {item.key === 'create' && <CreateMenu />}
              {item.to && <MenuLink item={item} />}
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}

// The items with a number over the icon.
const badges: Partial<Record<MenuKey, ReactNode>> = { notifications: <NotificationBadge />, messages: <MessageBadge /> };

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
      {Icon && !badges[item.key] && <Icon filled={isActive} className={iconStyle} />}
      {Icon && badges[item.key] && (
        <span className="relative shrink-0">
          <Icon filled={isActive} className={iconStyle} />
          {badges[item.key]}
        </span>
      )}
      <span className={`${nameStyle} ${isActive ? 'font-bold' : ''}`}>{t(`menu.${item.key}`)}</span>
    </Link>
  );
}

/** New notifications and the follow requests that wait for an answer, in one number. */
function NotificationBadge() {
  const { t } = useTranslation('notifications');
  const count = useNewCount();
  return <Badge count={count} name={t('badge', { number: count })} />;
}

/** The number of unread chats over the icon of messages. */
function MessageBadge() {
  const { t } = useTranslation('messages');
  const { unread } = useMessageCounts();
  return <Badge count={unread} name={t('unreadNumber', { number: unread })} />;
}

/** A small blue number. `name` is for a screen reader. Zero is not shown. */
function Badge({ count, name }: { count: number; name: string }) {
  if (count === 0) return null;
  return (
    <span className="absolute -top-1.5 -right-1.5 min-w-4.5 rounded-full bg-accent px-1 text-center text-[11px] leading-4.5 font-semibold text-on-accent">
      <span aria-hidden>{count > 99 ? '99+' : count}</span>
      <span className="sr-only">{name}</span>
    </span>
  );
}
