// The comments under a post: the number, the form and the list.
import { useEffect, useId, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import type { PostView } from '../post/api';
import { CommentForm } from './comment-form';
import { CommentList, useMainComments } from './comment-list';

export function Comments({ post }: { post: PostView }) {
  const { t } = useTranslation('comments');
  const titleId = useId();
  const main = useMainComments(post.id);
  const section = useRef<HTMLElement>(null);
  const isLoaded = main.list.data !== undefined;
  // /p/<id>#comments: the browser looks for this place too early, while the page is still short.
  useEffect(() => {
    if (isLoaded && window.location.hash === '#comments') section.current?.scrollIntoView();
  }, [isLoaded]);

  return (
    <section ref={section} id="comments" aria-labelledby={titleId} className="mt-6 scroll-mt-16 border-t border-border pt-4">
      <h2 id={titleId} className="mb-3 font-semibold">{t('title', { number: post.counts.comments })}</h2>
      {main.canReact && <CommentForm postId={post.id} mainId={null} label={t('form.label')} />}
      <CommentList postId={post.id} main={main} />
    </section>
  );
}
