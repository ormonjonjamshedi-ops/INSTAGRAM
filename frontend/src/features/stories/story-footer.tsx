// The line under the story of another person: write to the author, like, send to other people.
import { MessageCircle, Send } from 'lucide-react';
import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { HeartButton } from '../likes/heart-button';
import type { Story } from './api';
import { useLikeStory } from './api';
import { StoryReply } from './story-reply';

type StoryFooterProps = {
  story: Story;
  authorId: string;
  isSent: boolean; // to other people
  isWriting: boolean;
  onWriting: (isWriting: boolean) => void;
  onLike: (isLiked: boolean) => void;
  onShare: () => void;
};

const icon = 'cursor-pointer p-1.5 hover:opacity-70';

export function StoryFooter({ story, authorId, isSent, isWriting, onWriting, onLike, onShare }: StoryFooterProps) {
  const { t } = useTranslation('stories');
  const field = useRef<HTMLInputElement>(null);
  const like = useLikeStory(story.id, onLike);

  return (
    <footer>
      <div className="flex items-start gap-1">
        <StoryReply field={field} authorId={authorId} storyId={story.id} onWriting={onWriting} />
        {/* While I write, the text needs the whole line. */}
        <div className={`flex pt-1 ${isWriting ? 'hidden' : ''}`}>
          <HeartButton liked={story.isLiked} name={t(story.isLiked ? 'like.remove' : 'like.add')} onPress={() => like.press(!story.isLiked)} heartSize="size-6" className="p-1.5" />
          <button type="button" aria-label={t('reply.open')} title={t('reply.open')} onClick={() => field.current?.focus()} className={icon}>
            <MessageCircle aria-hidden className="size-6" />
          </button>
          <button type="button" aria-label={t('share.open')} title={t('share.open')} aria-haspopup="dialog" onClick={onShare} className={icon}>
            <Send aria-hidden className="size-6" />
          </button>
        </div>
      </div>
      {isSent && <p role="status" className="pt-1 pl-4 text-xs text-muted">{t('share.sent')}</p>}
      {like.isError && <p role="alert" className="pt-1 pl-4 text-xs">{t('like.failed')}</p>}
    </footer>
  );
}
