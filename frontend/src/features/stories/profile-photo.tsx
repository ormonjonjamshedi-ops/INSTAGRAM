// The photo in a profile. With active stories it has a ring and opens them.
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Avatar } from '../../shared/ui/avatar';
import type { Profile } from '../profile/use-profile';
import { useStoriesOf, type StoryGroup } from './api';
import { StoryRing } from './story-ring';
import { StoryViewer } from './story-viewer';

const size = 'size-20 md:size-36';

export function ProfilePhoto({ profile }: { profile: Profile }) {
  const { t } = useTranslation('stories');
  const { data: group } = useStoriesOf(profile.username, profile.canViewContent);
  const [opened, setOpened] = useState<StoryGroup | null>(null);

  // The account could be closed a moment ago, but the old answer is still here.
  const shown = profile.canViewContent ? group : null;
  return (
    <>
      {shown ? (
        <button type="button" onClick={() => setOpened(shown)} aria-label={t(shown.hasUnseen ? 'openNew' : 'open', { name: profile.username })}
          className="shrink-0 cursor-pointer rounded-full">
          <StoryRing url={profile.avatarUrl} look={shown.hasUnseen || shown.isMe ? 'new' : 'seen'} className={size} />
        </button>
      ) : <Avatar url={profile.avatarUrl} className={size} />}
      {opened && <StoryViewer groups={[opened]} start={0} onClose={() => setOpened(null)} />}
    </>
  );
}
