// The photos of a comment that I have chosen but not sent yet. In a chat it is chosen-files.tsx.
import { X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { UploadItem, useUploadList } from '../media/use-upload-list';
import { Problems } from '../post/file-list';
import { Picture, StateText } from '../post/file-tile';

export function AttachedFiles({ list }: { list: ReturnType<typeof useUploadList> }) {
  const { items, refused, isTooMany, remove, retry } = list;
  return (
    <>
      <Problems files={items} refused={refused} isTooMany={isTooMany} />
      {items.length > 0 && <FileTiles items={items} onRemove={remove} onRetry={retry} />}
    </>
  );
}

type FileTilesProps = { items: UploadItem[]; onRemove: (key: string) => void; onRetry: (key: string) => void };

/** Small pictures in one line. */
export const FileTiles = ({ items, onRemove, onRetry }: FileTilesProps) => (
  <ul className="flex gap-3 overflow-x-auto py-2">
    {items.map((item) => <Tile key={item.key} item={item} onRemove={() => onRemove(item.key)} onRetry={() => onRetry(item.key)} />)}
  </ul>
);

function Tile({ item, onRemove, onRetry }: { item: UploadItem; onRemove: () => void; onRetry: () => void }) {
  const { t } = useTranslation('media');
  const { name, state } = item;
  return (
    <li aria-label={name} className="w-24 shrink-0 text-xs">
      <div className="relative aspect-square overflow-hidden rounded-lg border border-border bg-surface">
        <Picture item={item} />
        <button type="button" onClick={onRemove} aria-label={t('remove', { name })} title={t('remove', { name })}
          className="absolute top-1 right-1 cursor-pointer rounded-full bg-bg p-1 text-text hover:opacity-70">
          <X aria-hidden className="size-4" />
        </button>
      </div>
      <p role="status" className="pt-1 text-muted"><StateText item={item} /></p>
      {state === 'failed' && (
        <button type="button" onClick={onRetry} aria-label={t('retryFile', { name })} className="cursor-pointer font-semibold text-accent hover:opacity-70">{t('retry')}</button>
      )}
    </li>
  );
}
