// All items of the menu, in the order of the computer. Every item has its own page (see router.tsx).
import {
  Clapperboard,
  Compass,
  Heart,
  House,
  Menu,
  MessageCircle,
  Search,
  SquarePlus,
  User,
  UserPlus,
  type LucideIcon,
} from 'lucide-react';

export type MenuKey =
  | 'home'
  | 'search'
  | 'explore'
  | 'reels'
  | 'messages'
  | 'notifications'
  | 'requests'
  | 'create'
  | 'profile'
  | 'more';

export type MenuItem = {
  key: MenuKey; // the name of the text in locales/*/shell.json
  to?: string; // the address of the page. "More" has no page, it opens a small window
  icon: LucideIcon;
};

export const menuItems: MenuItem[] = [
  { key: 'home', to: '/', icon: House },
  { key: 'search', to: '/search', icon: Search },
  { key: 'explore', to: '/explore', icon: Compass },
  { key: 'reels', to: '/reels', icon: Clapperboard },
  { key: 'messages', to: '/messages', icon: MessageCircle },
  { key: 'notifications', to: '/notifications', icon: Heart },
  { key: 'requests', to: '/requests', icon: UserPlus },
  { key: 'create', to: '/create', icon: SquarePlus },
  { key: 'profile', to: '/profile', icon: User },
  { key: 'more', icon: Menu },
];

// On a phone these five are at the bottom, in this order. All the others are on top.
export const phoneBottom: MenuKey[] = ['home', 'search', 'create', 'reels', 'profile'];
