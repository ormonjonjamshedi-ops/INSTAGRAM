// The tab "Saved" of my own profile.
import { Bookmark } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { usePostList } from '../post/api';
import { PostList } from '../post/post-grid';

export function SavedPosts() {
  const { t } = useTranslation('profile');
  return <PostList list={usePostList(['saved'], '/me/saved')} icon={Bookmark} empty={t('empty.saved')} />;
}
