// Кнопка репоста под постом.
import { Repeat2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { PostView } from '../post/api';
import { useRepost } from './api';

export function RepostButton({ post }: { post: PostView }) {
  const { t } = useTranslation('reposts');
  const { press, isError } = useRepost(post);
  const { reposted, canRepost } = post.viewer;
  // Свой пост и пост закрытого аккаунта репостить нельзя, но старый репост можно отменить.
  const isOff = !reposted && !canRepost;
  const name = isOff ? t('off') : reposted ? t('cancel') : t('add');
  return (
    <div className="flex flex-wrap items-center gap-3 py-2 text-sm">
      <button type="button" onClick={press} disabled={isOff} aria-pressed={reposted} title={name}
        className={`flex cursor-pointer items-center py-1 hover:opacity-70 disabled:cursor-not-allowed disabled:text-muted disabled:opacity-50 ${reposted ? 'text-accent' : ''}`}>
        <Repeat2 aria-hidden strokeWidth={reposted ? 3.5 : 2} className="size-6" />
        <span className="sr-only">{name}</span>
      </button>
      {isError && <span role="alert" className="text-muted">{t('failed')}</span>}
    </div>
  );
}
