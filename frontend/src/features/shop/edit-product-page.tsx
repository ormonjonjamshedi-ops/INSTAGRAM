'use client';

// /shop/<id>/edit: only for the owner of the product.
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useTranslation } from 'react-i18next';
import { NotFoundPage } from '../../shell/not-found-page';
import { postPath, usePostToEdit } from '../post/api';
import { WithPost } from '../post/with-post';
import { ProductForm } from './product-form';

export function EditProductPage() {
  const { t } = useTranslation('post');
  const router = useRouter();
  const { id } = useParams<{ id: string }>();
  return (
    <WithPost query={usePostToEdit(id)}>
      {({ product, ...post }) => (product && post.viewer.isOwner ? (
        // replace: the Back button must not open the form again.
        <ProductForm key={post.id} old={{ ...post, product }} onSaved={() => router.replace(postPath(post.id))}>
          <Link href={postPath(post.id)} className="py-1 text-center text-sm font-semibold hover:opacity-70">{t('editing.cancel')}</Link>
        </ProductForm>
      ) : <NotFoundPage />)}
    </WithPost>
  );
}
