// The tab "Shop" of a profile.
import { Store } from 'lucide-react';
import Link from 'next/link';
import { useTranslation } from 'react-i18next';
import { quietButton } from '../../shared/ui/button-style';
import { PrivateAccount } from '../follow/private-account';
import { isStatus } from '../post/api';
import { PostList } from '../post/post-grid';
import { useUserProducts } from './api';

export function ProductGrid({ username, isMe }: { username: string; isMe: boolean }) {
  const { t } = useTranslation('shop');
  const list = useUserProducts(username);
  if (isStatus(list.error, 403)) return <PrivateAccount />; // the account was closed a moment ago
  return (
    <>
      {isMe && <Link href="/shop/new" className={`my-3 block text-center ${quietButton}`}>{t('new')}</Link>}
      <PostList list={list} icon={Store} empty={t('empty')} />
    </>
  );
}
