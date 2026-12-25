// The tab "Liked" of my own profile: the reels I have liked. Nobody else has it.
import { Heart } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { PostList } from '../post/post-grid';
import { useLikedReels } from './api';

export function LikedReels() {
  const { t } = useTranslation('profile');
  return <PostList list={useLikedReels()} icon={Heart} empty={t('empty.liked')} showAuthor isReels />;
}
