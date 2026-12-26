// Люди, которые сейчас в эфире: стоят в ряду stories раньше остальных.
import Link from 'next/link';
import { useTranslation } from 'react-i18next';
import { StoryRing } from '../stories/story-ring';
import { livePath, useLives } from './api';

export function LiveCards() {
  const { t } = useTranslation('lives');
  const { data } = useLives();
  return data?.items.map(({ id, author }) => (
    <li key={id} className="shrink-0">
      <Link href={livePath(id)} aria-label={t('of', { name: author.username })} className="flex w-22 flex-col items-center gap-1.5 text-xs">
        <span className="relative">
          <StoryRing url={author.avatarUrl} look="new" className="size-18" />
          <span className="absolute bottom-0 left-1/2 -translate-x-1/2 rounded border-2 border-bg bg-accent px-1.5 text-[10px] font-bold text-on-accent">{t('live')}</span>
        </span>
        <span className="w-full truncate text-center font-semibold">{author.username}</span>
      </Link>
    </li>
  ));
}
