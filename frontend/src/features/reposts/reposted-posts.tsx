// Вкладка «Репостҳо» в профиле.
import { Repeat2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { PrivateAccount } from '../follow/private-account';
import { isStatus } from '../post/api';
import { PostList } from '../post/post-grid';
import { useReposts } from './api';

export function RepostedPosts({ username }: { username: string }) {
  const { t } = useTranslation('profile');
  const list = useReposts(username);
  if (isStatus(list.error, 403)) return <PrivateAccount />; // аккаунт закрыли только что
  return <PostList list={list} icon={Repeat2} empty={t('empty.reposts')} showAuthor />;
}
