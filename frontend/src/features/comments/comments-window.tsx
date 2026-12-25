// The comments over the feed. On a phone it comes from the bottom, on a computer it stands in the middle with the photo.
import { X } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { FullDialog } from '../../shared/ui/full-dialog';
import type { PostView } from '../post/api';
import { Carousel } from '../post/carousel';
import { CommentForm } from './comment-form';
import { CommentList, useMainComments } from './comment-list';

const place = 'mt-auto mb-0 h-[85dvh] w-full overflow-hidden rounded-t-2xl border border-border backdrop:backdrop-brightness-50 '
  + 'md:m-auto md:w-[min(32rem,90vw)] md:rounded-2xl';

type CommentsWindowProps = {
  post: PostView;
  onClose: () => void;
  isOverReel?: boolean; // the video goes on behind the window, so it is not shown a second time
};

export function CommentsWindow({ post, onClose, isOverReel = false }: CommentsWindowProps) {
  const { t } = useTranslation('comments');
  const main = useMainComments(post.id);
  const list = useRef<HTMLDivElement>(null);
  const title = t('title', { number: post.counts.comments });

  // A video of the feed must not speak behind the window.
  useEffect(() => {
    if (isOverReel) return;
    document.querySelectorAll('video').forEach((video) => video.pause());
  }, [isOverReel]);

  return (
    <FullDialog label={title} onClose={onClose} className={isOverReel ? place : `${place} lg:w-[min(64rem,90vw)]`} closesOutside>
      <div className="flex h-full">
        {!isOverReel && (
          <div className="hidden min-w-0 flex-1 items-center justify-center bg-surface lg:flex">
            {/* The narrowest file is 4:5, so with this width it is never higher than the window. */}
            <div className="w-full max-w-[68dvh]"><Carousel files={post.media} /></div>
          </div>
        )}
        <div className={`flex min-w-0 flex-1 flex-col ${isOverReel ? '' : 'lg:max-w-sm lg:border-l lg:border-border'}`}>
          <header className="flex items-center justify-between border-b border-border py-2 pr-2 pl-4">
            <h2 className="font-semibold">{title}</h2>
            <button type="button" aria-label={t('close')} title={t('close')} onClick={onClose} className="cursor-pointer p-2 hover:opacity-70">
              <X aria-hidden className="size-5" />
            </button>
          </header>
          <div ref={list} className="flex-1 overflow-y-auto overscroll-contain px-4 pb-4">
            <CommentList postId={post.id} main={main} />
          </div>
          {main.canReact && (
            <div className="border-t border-border px-4 py-1">
              {/* My new comment is the first one, so the list goes up to it. */}
              <CommentForm postId={post.id} mainId={null} label={t('form.label')} onSent={() => { list.current!.scrollTop = 0; }} />
            </div>
          )}
        </div>
      </div>
    </FullDialog>
  );
}
