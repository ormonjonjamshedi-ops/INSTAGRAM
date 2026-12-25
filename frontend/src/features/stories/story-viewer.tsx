// Shows stories over the whole page: all stories of one person, then the next person.
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { sendSeen, type StoryGroup } from './api';
import { FullDialog } from '../../shared/ui/full-dialog';
import { StoryScreen } from './story-screen';

type StoryViewerProps = {
  groups: StoryGroup[];
  start: number; // the number of the person
  startStory?: number; // without it we open the first story that I have not seen
  onClose: () => void;
};

const firstUnseen = (group: StoryGroup) => Math.max(0, group.stories.findIndex((story) => !story.isSeen));

export function StoryViewer({ groups: given, start, startStory, onClose }: StoryViewerProps) {
  const { t } = useTranslation('stories');
  const client = useQueryClient();
  const [groups, setGroups] = useState(given);
  const [place, setPlace] = useState({ person: start, story: startStory ?? firstUnseen(given[start]!) });
  const [isPaused, setIsPaused] = useState(false);
  const [isMuted, setIsMuted] = useState(true); // browsers do not start a video with sound themselves

  // The viewer closes: the rings, the numbers and the archive could have changed.
  useEffect(() => () => void client.invalidateQueries({ queryKey: ['stories'] }), [client]);

  const group = groups[place.person]!;
  const story = group.stories[place.story]!;
  const isFirst = place.person === 0 && place.story === 0;

  function go(step: 1 | -1) {
    setIsPaused(false);
    if (group.stories[place.story + step]) return setPlace({ ...place, story: place.story + step });
    const next = groups[place.person + step];
    if (next) return setPlace({ person: place.person + step, story: step === 1 ? firstUnseen(next) : next.stories.length - 1 });
    if (step === 1) onClose();
  }

  /** Kept here, so the heart is right when I come back to this story. */
  const like = (storyId: string, isLiked: boolean) => setGroups((old) => old.map((one) =>
    ({ ...one, stories: one.stories.map((other) => (other.id === storyId ? { ...other, isLiked } : other)) })));

  /** The person has deleted this story: show the next one of the same person, or close. */
  function forget(storyId: string) {
    const stories = group.stories.filter(({ id }) => id !== storyId);
    if (stories.length === 0) return onClose();
    setGroups(groups.map((other) => (other === group ? { ...group, stories } : other)));
    setPlace({ ...place, story: Math.min(place.story, stories.length - 1) });
    setIsPaused(false);
  }

  // window: the pressed button may disappear with its story, but the keys must still work.
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      // These keys are for the text, or for a window over the story.
      const target = event.target instanceof Element ? event.target : null;
      if (target?.closest('input') || target?.closest('dialog')?.parentElement?.closest('dialog')) return;
      if (event.key === 'ArrowLeft') go(-1);
      if (event.key === 'ArrowRight') go(1);
      // On a button or a link Space works as everywhere.
      if (event.key === ' ' && !(event.target as Element).closest('button, a')) {
        event.preventDefault();
        setIsPaused(!isPaused);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  return (
    <FullDialog label={t('viewer', { name: group.author.username })} onClose={onClose}>
      {/* key: every story starts from zero */}
      <StoryScreen key={story.id} group={group} story={story} isFirst={isFirst}
        isPaused={isPaused} onPause={setIsPaused} isMuted={isMuted} onMute={setIsMuted}
        onSeen={() => { if (!group.isMe) void sendSeen(story.id); }}
        onLike={like} onGo={go} onDeleted={forget} onClose={onClose} />
    </FullDialog>
  );
}
