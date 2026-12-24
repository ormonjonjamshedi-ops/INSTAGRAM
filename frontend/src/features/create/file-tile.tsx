// One chosen file: the picture, what is happening with it, and the buttons.
import { CircleAlert, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { UploadItem } from '../media/use-upload-list';

type FileTileProps = { item: UploadItem; onRemove: () => void; onRetry: () => void };

export function FileTile({ item, onRemove, onRetry }: FileTileProps) {
  const { t } = useTranslation('media');
  const { name, state } = item;
  return (
    <li aria-label={name} className="flex min-w-0 flex-col gap-1">
      <div className="relative aspect-square overflow-hidden rounded-lg border border-border bg-surface">
        <Picture item={item} />
        <button type="button" onClick={onRemove} aria-label={t('remove', { name })}
          className="absolute top-1.5 right-1.5 cursor-pointer rounded-full bg-bg p-1.5 text-text hover:opacity-70">
          <X aria-hidden className="size-4" />
        </button>
      </div>
      <p className="truncate text-sm" title={name}>{name}</p>
      <p role="status" className="flex items-start gap-1 text-xs text-muted">
        {state === 'failed' && <CircleAlert aria-hidden className="size-4 shrink-0" />}
        <StateText item={item} />
      </p>
      {state === 'failed' && (
        <button type="button" onClick={onRetry} aria-label={t('retryFile', { name })}
          className="cursor-pointer self-start text-sm font-semibold text-accent hover:opacity-70">
          {t('retry')}
        </button>
      )}
    </li>
  );
}

function Picture({ item: { name, kind, previewUrl, media } }: { item: UploadItem }) {
  const { t } = useTranslation('media');
  if (kind === 'photo') return <img src={previewUrl} alt="" className="size-full object-cover" />;
  if (!media) return <video src={previewUrl} aria-hidden muted playsInline preload="metadata" className="size-full object-cover opacity-50" />;
  return <video src={media.url} aria-label={t('video', { name })} controls playsInline preload="metadata" className="size-full bg-black object-contain" />;
}

function StateText({ item: { kind, state, progress, error } }: { item: UploadItem }) {
  const { t } = useTranslation('media');
  if (state === 'failed') return t(error === 'NO_ANSWER' ? 'errors.NO_ANSWER' : 'errors.UNKNOWN');
  if (state === 'preparing' && kind === 'video') return t('state.percent', { percent: Math.floor(progress * 100) });
  return t(`state.${state}`);
}
