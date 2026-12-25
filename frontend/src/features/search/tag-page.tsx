'use client';

// /tags/<name>: the posts with one hashtag.
import { Hash } from 'lucide-react';
import { useParams } from 'next/navigation';
import { useTranslation } from 'react-i18next';
import { PostList } from '../post/post-grid';
import { useTagPosts } from './api';

export function TagPage() {
  const { t } = useTranslation('search');
  const name = readName(useParams<{ name: string }>().name);
  return (
    <>
      <h1 className="mb-5 text-2xl font-bold wrap-anywhere">#{name}</h1>
      <PostList list={useTagPosts(name)} icon={Hash} empty={t('noPosts')} />
    </>
  );
}

/** Next.js gives the name as it is in the address: "%D0%BA%D3%AF%D2%B3" and not "кӯҳ". */
function readName(name: string): string {
  try {
    return decodeURIComponent(name);
  } catch {
    return name; // somebody has typed a wrong address
  }
}
