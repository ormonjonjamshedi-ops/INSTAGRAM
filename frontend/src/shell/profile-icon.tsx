// In the menu the profile is a small round picture. The open page has a ring around it.
import { useMe } from '../features/auth/use-me';
import { Avatar } from '../shared/ui/avatar';
import type { IconProps } from '../shared/ui/icons';

export function ProfileIcon({ filled = false, className = '' }: IconProps) {
  const me = useMe();
  return (
    <span data-filled={filled} className={`rounded-full ${filled ? 'ring-2 ring-text' : ''} ${className}`}>
      <Avatar url={me?.avatarUrl} className="size-full" />
    </span>
  );
}
