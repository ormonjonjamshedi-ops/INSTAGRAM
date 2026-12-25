// Кнопка репоста и число под постом.
import { useTranslation } from 'react-i18next';
import type { PostView } from '../post/api';
import { useRepost } from './api';
import { RepostIcon } from './repost-icon';

export function RepostButton({ post }: { post: PostView }) {
  const { t } = useTranslation('reposts');
  const { press, isError } = useRepost(post);
  const { reposted, canRepost } = post.viewer;
  // Свой пост и пост закрытого аккаунта репостить нельзя, но старый репост можно отменить.
  const isOff = !reposted && !canRepost;
  const number = post.counts.reposts;
  const name = `${isOff ? t('off') : reposted ? t('cancel') : t('add')} (${number})`;
  return (
    <div className="flex flex-wrap items-center gap-3 py-2 text-sm">
      <button type="button" onClick={press} disabled={isOff} aria-pressed={reposted} aria-label={name} title={name}
        className="flex cursor-pointer items-center gap-2 py-1 font-semibold hover:opacity-70 disabled:cursor-not-allowed disabled:text-muted disabled:opacity-50">
        <RepostIcon reposted={reposted} className="size-6" />
        {number}
      </button>
      {isError && <span role="alert" className="text-muted">{t('failed')}</span>}
    </div>
  );
}
