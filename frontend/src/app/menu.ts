import {
  Clapperboard, Compass, Heart, House, Menu, MessageCircle, Search, SquarePlus, User, UserPlus, type LucideIcon,
} from 'lucide-react';

export type MenuKey =
  | 'home' | 'search' | 'explore' | 'reels' | 'messages' | 'notifications' | 'requests' | 'create' | 'profile' | 'more';

export type MenuItem = { key: MenuKey; to?: string; icon: LucideIcon; enabled: boolean };

/** Final order. A feature that becomes ready only sets `enabled: true` and `to` on its own item. */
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
