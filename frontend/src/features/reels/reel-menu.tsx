// "More": the page of the post, and for the owner also "Edit" and "Delete".
import { ExternalLink } from 'lucide-react';
import Link from 'next/link';
import { useTranslation } from 'react-i18next';
import { postPath, type PostView } from '../post/api';
import { OwnerActions } from '../post/owner-actions';
import { SmallWindow } from './reel-window';

export function ReelMenu({ post, onClose }: { post: PostView; onClose: () => void }) {
  const { t } = useTranslation('reels');
  return (
    <SmallWindow title={t('menu.title')} onClose={onClose}>
      <Link href={postPath(post.id)} className="flex items-center gap-3 py-3 text-sm font-semibold hover:opacity-70">
        <ExternalLink aria-hidden className="size-5" />
        {t('menu.post')}
      </Link>
      {post.viewer.isOwner && <div className="py-2"><OwnerActions post={post} /></div>}
    </SmallWindow>
  );
}
