'use client';

// /profile: a short address that always opens my own profile.
import { GoTo } from '../auth/guards';
import { useMe } from '../auth/use-me';
import { profilePath } from './use-profile';

export function MyProfilePage() {
  const me = useMe();
  return me ? <GoTo address={profilePath(me.username)} /> : null;
}
