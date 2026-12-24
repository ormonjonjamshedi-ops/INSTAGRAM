// Список людей с четырьмя состояниями: загрузка, ошибка, пусто, готово.
import { LoaderCircle } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Avatar } from '../../shared/ui/avatar';
import { quietButton } from '../../shared/ui/button-style';
import { profilePath } from '../profile/use-profile';
import type { Card, List } from './api';

type PeopleListProps<T> = {
  list: List<T>;
  empty: ReactNode; // что показать, когда людей нет
  action: (person: T) => ReactNode; // кнопки справа от имени
  hasMoreButton?: boolean; // в правой колонке кнопка «Показать ещё» не нужна
};

export function PeopleList<T extends Card>({ list, empty, action, hasMoreButton = true }: PeopleListProps<T>) {
  const { t } = useTranslation('follow');
  const { items, error } = list;

  if (!items && error) {
    return (
      <div role="alert" className="flex flex-col items-center gap-3 py-8 text-center text-muted">
        {t('listFailed')}
        <button type="button" className={quietButton} onClick={list.retry}>{t('retry')}</button>
      </div>
    );
  }
  if (!items) {
    return (
      <p role="status" className="flex items-center justify-center gap-3 py-8 text-muted">
        <LoaderCircle aria-hidden className="size-5 animate-spin" />
        {t('loading')}
      </p>
    );
  }
  if (items.length === 0) return empty;

  return (
    <>
      <ul>
        {items.map((person) => (
          <li key={person.id} className="flex items-center gap-3 py-2">
            <Link href={profilePath(person.username)} className="flex min-w-0 flex-1 items-center gap-3">
              <Avatar url={person.avatarUrl} className="size-11" />
              <span className="min-w-0 text-sm">
                <b className="block truncate font-semibold">{person.username}</b>
                <span className="block truncate text-muted">{person.fullName}</span>
              </span>
            </Link>
            {action(person)}
          </li>
        ))}
      </ul>
      {error && <p role="alert" className="py-2 text-center text-sm text-muted">{t('listFailed')}</p>}
      {hasMoreButton && list.hasMore && (
        <button type="button" disabled={list.isLoadingMore} onClick={list.loadMore} className={`my-3 w-full ${quietButton}`}>
          {t('more')}
        </button>
      )}
    </>
  );
}
