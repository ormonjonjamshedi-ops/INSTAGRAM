// All items of the menu, in the order of the computer. Every item has its own page (see src/app/).
import type { ComponentType } from 'react';
import { HeartIcon, HomeIcon, MessagesIcon, ReelsIcon, SearchIcon, type IconProps } from '../shared/ui/icons';
import { ProfileIcon } from './profile-icon';

export type MenuKey =
  | 'home'
  | 'reels'
  | 'messages'
  | 'search'
  | 'notifications'
  | 'create'
  | 'profile'
  | 'more';

export type MenuItem = {
  key: MenuKey; // the name of the text in locales/*/shell.json
  to?: string; // the address of the page. "Create" and "More" open a small window instead
  icon?: ComponentType<IconProps>; // those two draw their own icons
};

export const menuItems: MenuItem[] = [
  { key: 'home', to: '/', icon: HomeIcon },
  { key: 'reels', to: '/reels', icon: ReelsIcon },
  { key: 'messages', to: '/messages', icon: MessagesIcon },
  { key: 'search', to: '/search', icon: SearchIcon },
  { key: 'notifications', to: '/notifications', icon: HeartIcon },
  { key: 'create' },
  { key: 'profile', to: '/profile', icon: ProfileIcon },
  { key: 'more' },
];

// On a phone these five are at the bottom, in this order. All the others are on top.
export const phoneBottom: MenuKey[] = ['home', 'search', 'create', 'reels', 'profile'];
