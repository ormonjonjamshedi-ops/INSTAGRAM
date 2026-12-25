// Copies the full link of a post.
import type { LucideIcon } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { postPath } from './api';

export function CopyLink({ postId, icon: Icon }: { postId: string; icon: LucideIcon }) {
  const { t } = useTranslation('post');
  const [result, setResult] = useState<'done' | 'failed' | null>(null);

  async function copy() {
    setResult(null);
    try {
      // An old browser or a site without https has no clipboard. Then this line fails too.
      await navigator.clipboard.writeText(window.location.origin + postPath(postId));
      setResult('done');
    } catch {
      setResult('failed');
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-3 text-sm">
      <button type="button" onClick={() => void copy()} className="flex cursor-pointer items-center gap-3 py-2 font-semibold hover:opacity-70">
        <Icon aria-hidden className="size-5" />
        {t('share.copy')}
      </button>
      {result === 'done' && <span role="status" className="text-muted">{t('share.done')}</span>}
      {result === 'failed' && <span role="alert" className="text-muted">{t('share.failed')}</span>}
    </div>
  );
}
