// All items of the menu, in the order of the computer. Every item has its own page (see router.tsx).
import type { ComponentType } from 'react';
import { CreateIcon, ExploreIcon, HeartIcon, HomeIcon, MessagesIcon, ReelsIcon, RequestsIcon, SearchIcon, type IconProps } from '../shared/ui/icons';
import { ProfileIcon } from './profile-icon';

export type MenuKey =
  | 'home'
  | 'reels'
  | 'messages'
  | 'search'
  | 'explore'
  | 'notifications'
  | 'requests'
  | 'create'
  | 'profile'
  | 'more';

export type MenuItem = {
  key: MenuKey; // the name of the text in locales/*/shell.json
  to?: string; // the address of the page. "More" has no page, it opens a small window
  icon?: ComponentType<IconProps>; // "More" draws its own icon
};

export const menuItems: MenuItem[] = [
  { key: 'home', to: '/', icon: HomeIcon },
  { key: 'reels', to: '/reels', icon: ReelsIcon },
  { key: 'messages', to: '/messages', icon: MessagesIcon },
  { key: 'search', to: '/search', icon: SearchIcon },
  { key: 'explore', to: '/explore', icon: ExploreIcon },
  { key: 'notifications', to: '/notifications', icon: HeartIcon },
  { key: 'requests', to: '/requests', icon: RequestsIcon },
  { key: 'create', to: '/create', icon: CreateIcon },
  { key: 'profile', to: '/profile', icon: ProfileIcon },
  { key: 'more' },
];

// On a phone these five are at the bottom, in this order. All the others are on top.
export const phoneBottom: MenuKey[] = ['home', 'search', 'create', 'reels', 'profile'];
