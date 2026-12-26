// The row above the feed: my story and the stories of the people I follow.
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useMe } from '../auth/use-me';
import { LiveCards } from '../lives/live-cards';
import { useStoryRow, type StoryGroup } from './api';
import { NewStory } from './new-story';
import { StoryRing } from './story-ring';
import { StoryViewer } from './story-viewer';

const round = 'flex w-22 cursor-pointer flex-col items-center gap-1.5 text-xs';
const plus = 'size-6 rounded-full border-2 border-bg bg-accent p-0.5 text-on-accent';

export function StoryRow() {
  const { t } = useTranslation(['stories', 'pages']);
  const me = useMe();
  const { data, error, isFetching, refetch } = useStoryRow();
  const [isAdding, setIsAdding] = useState(false);
  // The groups as they were at the press: a new answer of the server must not move the open stories.
  const [opened, setOpened] = useState<{ groups: StoryGroup[]; start: number } | null>(null);

  const groups = data ?? [];
  const mine = groups.find((group) => group.isMe);
  const open = (group: StoryGroup) => setOpened({ groups, start: groups.indexOf(group) });

  return (
    <section aria-label={t('row')} aria-busy={isFetching && !data} className="pb-4">
      {/* relative: hidden texts for screen readers stay inside the row and do not make the page wider */}
      <ul className="relative flex gap-2 overflow-x-auto p-1">
        <li className="relative shrink-0">
          <button type="button" onClick={() => (mine ? open(mine) : setIsAdding(true))} className={`${round} text-muted`}>
            <span className="relative">
              <StoryRing url={me?.avatarUrl} look={mine ? 'new' : 'none'} className="size-18" />
              {!mine && <Plus aria-hidden strokeWidth={3} className={`absolute right-0 bottom-0 ${plus}`} />}
            </span>
            {t('pages:home.story')}
          </button>
          {mine && (
            <button type="button" aria-label={t('add')} title={t('add')} onClick={() => setIsAdding(true)}
              className="absolute top-14 right-1 cursor-pointer rounded-full">
              <Plus aria-hidden strokeWidth={3} className={plus} />
            </button>
          )}
        </li>
        <LiveCards />
        {groups.filter((group) => !group.isMe).map((group) => (
          <li key={group.author.id} className="shrink-0">
            <button type="button" onClick={() => open(group)} className={round}>
              <StoryRing url={group.author.avatarUrl} look={group.hasUnseen ? 'new' : 'seen'} className="size-18" />
              <span className={`w-full truncate ${group.hasUnseen ? 'font-semibold' : 'text-muted'}`}>{group.author.username}</span>
              <span className="sr-only">{group.hasUnseen ? t('unseen') : t('seen')}</span>
            </button>
          </li>
        ))}
        {!data && isFetching && <li role="status" className="self-center px-3 text-sm text-muted">{t('loading')}</li>}
        {!data && !isFetching && error && (
          <li role="alert" className="flex flex-col items-start gap-1 self-center px-3 text-sm text-muted">
            {t('failed')}
            <button type="button" onClick={() => void refetch()} className="cursor-pointer font-semibold text-accent hover:opacity-70">{t('retry')}</button>
          </li>
        )}
      </ul>
      {isAdding && <NewStory onClose={() => setIsAdding(false)} />}
      {opened && <StoryViewer groups={opened.groups} start={opened.start} onClose={() => setOpened(null)} />}
    </section>
  );
}
