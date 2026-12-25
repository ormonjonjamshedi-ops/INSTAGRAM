// The photo of a person with a ring: blue when there is a story that I have not seen.
import { Avatar } from '../../shared/ui/avatar';

type StoryRingProps = { url?: string | null; look: 'new' | 'seen' | 'none'; className: string };

const colours = { new: 'border-accent', seen: 'border-muted', none: 'border-border' };

export function StoryRing({ url, look, className }: StoryRingProps) {
  return (
    <span data-ring={look} className={`block shrink-0 rounded-full border-2 p-1 ${colours[look]}`}>
      <Avatar url={url} className={className} />
    </span>
  );
}
