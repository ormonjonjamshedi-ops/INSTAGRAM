// A story inside a message, and the text about it. A press opens the story.
import { useQueryClient } from '@tanstack/react-query';
import { Play } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Avatar } from '../../shared/ui/avatar';
import { useMe } from '../auth/use-me';
import { LinkedText } from '../post/linked-text';
import type { LoneStory } from '../stories/api';
import { StoryViewer } from '../stories/story-viewer';
import { textStyle } from './bubble-style';

type StoryLookProps = { story: LoneStory | null; text: string | null; isMine: boolean };

export function StoryLook({ story, text, isMine }: StoryLookProps) {
  const { t } = useTranslation('messages');
  return (
    <div className={`flex min-w-0 max-w-[75%] flex-col gap-1 ${isMine ? 'items-end' : 'items-start'}`}>
      {story ? <Cover story={story} /> : <p className="px-1 text-xs text-muted italic">{t('storyGone')}</p>}
      {text && <p className={textStyle(isMine, 'max-w-full')}><LinkedText text={text} /></p>}
    </div>
  );
}

function Cover({ story }: { story: LoneStory }) {
  const { t } = useTranslation('messages');
  const client = useQueryClient();
  const me = useMe();
  const [isOpen, setIsOpen] = useState(false);
  const { author, media } = story;

  function close() {
    setIsOpen(false);
    void client.invalidateQueries({ queryKey: ['messages'] }); // the like of the story could have changed
  }
  return (
    <>
      <button type="button" onClick={() => setIsOpen(true)} aria-haspopup="dialog" aria-label={t('storyOf', { name: author.username })}
        className="always-dark relative block aspect-[9/16] w-32 cursor-pointer overflow-hidden rounded-2xl bg-bg text-left text-xs text-text hover:opacity-90">
        {media.kind === 'IMAGE'
          ? <img src={media.url} alt="" className="size-full object-cover" />
          // #t: a phone shows the first picture of the video only when it is asked for a moment
          : <video src={`${media.url}#t=0.1`} aria-hidden muted playsInline preload="metadata" className="size-full object-cover" />}
        <span className="on-video absolute inset-x-0 top-0 flex items-center gap-1.5 bg-linear-to-b from-bg/60 to-transparent p-2 pb-5">
          <Avatar url={author.avatarUrl} className="size-5" />
          <b className="min-w-0 flex-1 truncate font-semibold">{author.username}</b>
        </span>
        {media.kind === 'VIDEO' && <Play aria-hidden className="on-video absolute inset-0 m-auto size-8 fill-current" />}
      </button>
      {isOpen && <StoryViewer groups={[{ author, isMe: author.id === me?.id, hasUnseen: !story.isSeen, stories: [story] }]} start={0} onClose={close} />}
    </>
  );
}
