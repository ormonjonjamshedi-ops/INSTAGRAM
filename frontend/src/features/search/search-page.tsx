'use client';

// /search: an empty field shows the popular posts (Explore), a text shows hashtags and people.
import { Images } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { PostList } from '../post/post-grid';
import { useExplore } from './api';
import { FoundPeople, FoundTags } from './search-results';
import { useSearchText } from './use-search-text';

const MAX_LENGTH = 100; // the server takes no more

export function SearchPage() {
  const { t } = useTranslation(['search', 'shell']);
  const name = t('shell:menu.search');
  const { text, setText, wanted } = useSearchText();
  const tagsOnly = wanted.startsWith('#');
  const isEmpty = wanted.replace(/^#/, '').trim() === ''; // "#" alone is not a name yet
  return (
    <>
      <h1 className="mb-5 text-2xl font-bold">{name}</h1>
      <input type="search" value={text} onChange={(event) => setText(event.target.value)} maxLength={MAX_LENGTH}
        aria-label={name} placeholder={t('placeholder')} autoComplete="off"
        className="mb-6 w-full rounded-lg bg-surface px-4 py-2.5 text-base placeholder:text-muted" />
      {isEmpty && <Explore />}
      {!isEmpty && <FoundTags text={wanted} />}
      {!isEmpty && !tagsOnly && <FoundPeople text={wanted} />}
    </>
  );
}

function Explore() {
  const { t } = useTranslation('profile');
  return <PostList list={useExplore()} icon={Images} empty={t('empty.posts')} />;
}
