// Copies the full link of a post.
import { Send } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { postPath } from './api';

export function ShareButton({ postId }: { postId: string }) {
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
    <div className="flex flex-wrap items-center gap-3 py-2 text-sm">
      <button type="button" onClick={() => void copy()} title={t('share.button')} className="flex cursor-pointer items-center gap-2 py-1 font-semibold hover:opacity-70">
        <Send aria-hidden className="size-6" />
        <span className="sr-only">{t('share.button')}</span>
      </button>
      {result === 'done' && <span role="status" className="text-muted">{t('share.done')}</span>}
      {result === 'failed' && <span role="alert" className="text-muted">{t('share.failed')}</span>}
    </div>
  );
}
