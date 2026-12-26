'use client';

// /shop/new: a new product. Only for a seller.
import { Store } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslation } from 'react-i18next';
import { mainButton } from '../../shared/ui/button-style';
import { EmptyState } from '../../shared/ui/empty-state';
import { useMe } from '../auth/use-me';
import { postPath } from '../post/api';
import { useProfile } from '../profile/use-profile';
import { ProductForm } from './product-form';

export function NewProductPage() {
  const { t } = useTranslation('shop');
  const router = useRouter();
  const me = useMe();
  const { data: profile } = useProfile(me?.username ?? '');
  if (profile && !profile.isSeller) {
    return (
      <EmptyState icon={Store} title={t('errors.notSeller')}>
        <Link href="/settings/profile" className={mainButton}>{t('toSettings')}</Link>
      </EmptyState>
    );
  }
  return <ProductForm onSaved={(post) => router.push(postPath(post.id))} />;
}
