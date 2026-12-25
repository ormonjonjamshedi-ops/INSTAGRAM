// A photo or a video that is on its way to the server. It stands at the bottom of the chat, on my side.
import { X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { UploadItem } from '../media/use-upload-list';
import { Picture, StateText } from '../post/file-tile';

type UploadingFileProps = { item: UploadItem; onCancel: () => void; onRetry: () => void };

export function UploadingFile({ item, onCancel, onRetry }: UploadingFileProps) {
  const { t } = useTranslation('media');
  const { name, state } = item;
  const cancel = t('remove', { name });
  return (
    <li aria-label={name} className="ml-auto w-40 max-w-[75%] text-right text-xs">
      <div className="relative aspect-square overflow-hidden rounded-2xl border border-border bg-surface">
        <Picture item={item} />
        <button type="button" onClick={onCancel} aria-label={cancel} title={cancel}
          className="absolute top-1.5 right-1.5 cursor-pointer rounded-full bg-bg p-1 text-text hover:opacity-70">
          <X aria-hidden className="size-4" />
        </button>
      </div>
      <p role="status" className="pt-1 pr-2 text-muted"><StateText item={item} /></p>
      {state === 'failed' && (
        <button type="button" onClick={onRetry} aria-label={t('retryFile', { name })} className="cursor-pointer pr-2 font-semibold text-accent hover:opacity-70">{t('retry')}</button>
      )}
    </li>
  );
}
