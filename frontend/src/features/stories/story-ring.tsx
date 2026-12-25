// The photo of a person with a ring: colourful when there is a new story, grey when I have seen everything.
import { Avatar } from '../../shared/ui/avatar';

type StoryRingProps = { url?: string | null; look: 'new' | 'seen' | 'none'; className: string };

const colours = { new: 'bg-story-ring p-[3px]', seen: 'bg-muted p-0.5', none: 'bg-border p-0.5' };

export function StoryRing({ url, look, className }: StoryRingProps) {
  return (
    // The outer circle has the colour. The inner one has the colour of the page, so there is a gap around the photo.
    <span data-ring={look} className={`block shrink-0 rounded-full ${colours[look]}`}>
      <span className={`block rounded-full bg-bg ${look === 'new' ? 'p-[3px]' : 'p-1'}`}>
        <Avatar url={url} className={className} />
      </span>
    </span>
  );
}
