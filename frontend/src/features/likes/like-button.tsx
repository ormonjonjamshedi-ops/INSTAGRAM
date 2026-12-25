// Сердце и число под постом. Подходит для страницы поста и для ленты.
import { Heart } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { isStatus, type PostView } from '../post/api';
import { useLike } from './api';

export function LikeButton({ post }: { post: PostView }) {
  const { t } = useTranslation('likes');
  const { press, error } = useLike(post);
  const { liked } = post.viewer;
  const number = post.counts.likes;
  const name = liked ? t('remove', { number }) : t('add', { number });
  return (
    <div className="flex flex-wrap items-center gap-3 py-2 text-sm">
      <button type="button" onClick={press} aria-label={name} title={name} className="flex cursor-pointer items-center gap-2 py-1 font-semibold hover:opacity-70">
        <Heart aria-hidden className={`size-6 ${liked ? 'fill-current' : ''}`} />
        {number}
      </button>
      {/* 403: человек видит пост только через своё сохранение. */}
      {error && <span role="alert" className="text-muted">{isStatus(error, 403) ? t('onlyLook') : t('failed')}</span>}
    </div>
  );
}
