// The photo of a comment: the button that chooses it and its look in the list.
import { Image } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { PhotoView } from './api';

export function PhotoButton({ onChoose, className = '' }: { onChoose: (file: File) => void; className?: string }) {
  const { t } = useTranslation('comments');
  return (
    <label title={t('photo.add')} className={`shrink-0 cursor-pointer rounded-full p-1.5 text-text hover:opacity-70 has-disabled:cursor-default has-disabled:opacity-50 has-focus-visible:outline-2 ${className}`}>
      <Image aria-hidden className="size-5" />
      <span className="sr-only">{t('photo.add')}</span>
      <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) onChoose(file);
          event.target.value = ''; // the same file can be chosen again
        }} />
    </label>
  );
}

/** A press opens it big. Width and height tell the browser the shape, so the list does not jump while it loads. */
export function CommentPhoto({ photo: { url, width, height }, by }: { photo: PhotoView; by: string }) {
  const { t } = useTranslation('comments');
  return (
    <a href={url} target="_blank" rel="noreferrer" className="mt-1.5 block w-fit max-w-full">
      <img src={url} width={width} height={height} alt={t('photo.by', { name: by })}
        className="h-auto max-h-60 w-auto max-w-full rounded-xl border border-border bg-surface" />
    </a>
  );
}
