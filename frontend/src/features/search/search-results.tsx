// What the search has found: hashtags and people. Each part has its own loading, error and empty look.
import { Hash, LoaderCircle } from 'lucide-react';
import Link from 'next/link';
import { useId, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { quietButton } from '../../shared/ui/button-style';
import { useMe } from '../auth/use-me';
import { FollowButton } from '../follow/follow-button';
import { PeopleList } from '../follow/people-list';
import { tagPath, useFoundPeople, useFoundTags } from './api';

export function FoundPeople({ text }: { text: string }) {
  const { t } = useTranslation('search');
  const me = useMe();
  return (
    <Part title={t('people')}>
      <PeopleList list={useFoundPeople(text)} empty={<Nothing>{t('noPeople')}</Nothing>}
        action={(person) => person.id !== me?.id && <FollowButton person={person} />} />
    </Part>
  );
}

export function FoundTags({ text }: { text: string }) {
  const { t } = useTranslation('search');
  const { data: tags, isFetching, refetch } = useFoundTags(text);
  return (
    <Part title={t('tags')}>
      {!tags && isFetching && (
        <p role="status" className="flex items-center justify-center gap-3 py-8 text-muted">
          <LoaderCircle aria-hidden className="size-5 animate-spin" />
          {t('loading')}
        </p>
      )}
      {!tags && !isFetching && (
        <div role="alert" className="flex flex-col items-center gap-3 py-8 text-center text-muted">
          {t('failed')}
          <button type="button" className={quietButton} onClick={() => void refetch()}>{t('retry')}</button>
        </div>
      )}
      {tags?.length === 0 && <Nothing>{t('noTags')}</Nothing>}
      <ul>
        {tags?.map(({ name, posts }) => (
          <li key={name}>
            <Link href={tagPath(name)} className="flex items-center gap-3 py-2 hover:opacity-70">
              <span className="rounded-full border border-border p-2.5"><Hash aria-hidden className="size-5" /></span>
              <span className="min-w-0 text-sm">
                <b className="block truncate font-semibold">#{name}</b>
                <span className="block text-muted">{t('posts', { number: posts })}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </Part>
  );
}

function Part({ title, children }: { title: string; children: ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="mb-6">
      <h2 id={id} className="mb-2 font-semibold">{title}</h2>
      {children}
    </section>
  );
}

function Nothing({ children }: { children: ReactNode }) {
  return <p className="py-4 text-sm text-muted">{children}</p>;
}
