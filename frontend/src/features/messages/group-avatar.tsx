import { Users } from 'lucide-react';
import { Avatar } from '../../shared/ui/avatar';

/** The round photo of a group. Without a photo it is a picture of several people. */
export function GroupAvatar({ url, className }: { url: string | null; className: string }) {
  if (url) return <Avatar url={url} className={className} />;
  return (
    <span className={`flex shrink-0 items-center justify-center rounded-full bg-surface text-muted ${className}`}>
      <Users aria-hidden className="size-1/2" />
    </span>
  );
}
