// All items of the menu, in their final order.
// When your feature is ready, change only your own item: set `to` and `enabled: true`.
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
  to?: string; // the address of the page
  icon: LucideIcon;
  enabled: boolean; // false = hidden
};

export const menuItems: MenuItem[] = [
  { key: 'home', to: '/', icon: House, enabled: true },
  { key: 'search', icon: Search, enabled: false },
  { key: 'explore', icon: Compass, enabled: false },
  { key: 'reels', icon: Clapperboard, enabled: false },
  { key: 'messages', icon: MessageCircle, enabled: false },
  { key: 'notifications', icon: Heart, enabled: false },
  { key: 'requests', icon: UserPlus, enabled: false },
  { key: 'create', icon: SquarePlus, enabled: false },
  { key: 'profile', icon: User, enabled: false },
  { key: 'more', icon: Menu, enabled: true },
];
