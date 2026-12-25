// The window "New story": choose one photo or video, look at it, publish it.
import { CircleAlert, X } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ApiError } from '../../shared/api/client';
import { mainButton, quietButton } from '../../shared/ui/button-style';
import { useUploadList, type UploadItem } from '../media/use-upload-list';
import { StateText } from '../post/file-tile';
import { usePublishStory } from './api';
import { FullDialog } from '../../shared/ui/full-dialog';

export function NewStory({ onClose }: { onClose: () => void }) {
  const { t, i18n } = useTranslation(['stories', 'media']);
  const { items, refused, add, remove, retry } = useUploadList();
  const { mutate, isPending, isSuccess, error, reset } = usePublishStory(onClose);
  const item = items.at(-1);
  const isSending = isPending || isSuccess;

  /** A story has one file: the new one takes the place of the old one. */
  function choose(file: File) {
    reset(); // forget the error of the old file
    items.forEach(({ key }) => remove(key));
    add([file]);
  }

  return (
    <FullDialog label={t('new.title')} onClose={onClose}>
      <div className="mx-auto flex h-full max-w-[480px] flex-col gap-4 p-4">
        <header className="flex items-center justify-between">
          <h2 className="font-semibold">{t('new.title')}</h2>
          <button type="button" aria-label={t('close')} onClick={onClose} className="cursor-pointer rounded-full p-1.5 hover:opacity-70">
            <X aria-hidden className="size-6" />
          </button>
        </header>

        <div className="flex min-h-0 flex-1 items-center justify-center overflow-hidden rounded-xl border border-border bg-surface">
          {item ? <Preview key={item.key} item={item} /> : <p className="px-6 text-center text-muted">{t('new.place')}</p>}
        </div>

        {item && <p role="status" className="text-center text-sm text-muted"><StateText item={item} /></p>}
        {refused.map(({ name, error: code }) => (
          <Problem key={name}>{name}: {t(i18n.exists(`media:errors.${code}`) ? `media:errors.${code}` : 'media:errors.UNKNOWN')}</Problem>
        ))}
        {error && !isSending && <Problem>{t(reasonOf(error))}</Problem>}

        <div className="flex gap-2">
          <label className={`flex-1 text-center has-disabled:cursor-not-allowed has-disabled:text-muted has-focus-visible:outline-2 has-focus-visible:outline-offset-2 ${item ? quietButton : mainButton}`}>
            {item ? t('new.another') : t('new.choose')}
            <input type="file" disabled={isSending} className="sr-only"
              accept="image/jpeg,image/png,image/webp,video/mp4,video/webm,video/quicktime,.mov"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) choose(file);
                event.target.value = ''; // the same file can be chosen again
              }} />
          </label>
          {item?.state === 'failed' && (
            <button type="button" onClick={() => retry(item.key)} className={`flex-1 ${mainButton}`}>{t('retry')}</button>
          )}
          {item && item.state !== 'failed' && (
            <button type="button" disabled={!item.media || isSending} onClick={() => mutate(item.media!.id)} className={`flex-1 ${mainButton}`}>
              {isSending && t('new.sending')}
              {!isSending && (error ? t('retry') : t('new.publish'))}
            </button>
          )}
        </div>
      </div>
    </FullDialog>
  );
}

function Preview({ item: { name, kind, previewUrl, media } }: { item: UploadItem }) {
  const { t } = useTranslation('media');
  const style = 'size-full object-contain';
  if (kind === 'photo') return <img src={previewUrl} alt={name} className={style} />;
  // The chosen file may be a kind that this browser cannot play. The ready MP4 always can be played.
  if (!media) return <video src={previewUrl} aria-hidden muted playsInline preload="metadata" className={`${style} opacity-50`} />;
  return <video src={media.url} aria-label={t('video', { name })} controls playsInline preload="metadata" className={style} />;
}

function Problem({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="flex items-center gap-2 text-sm wrap-anywhere">
      <CircleAlert aria-hidden className="size-5 shrink-0" />
      <span>{children}</span>
    </p>
  );
}

function reasonOf(error: Error) {
  if (!(error instanceof ApiError)) return 'new.failed';
  // The server does not take the file: usually the last try made the story, but its answer was lost.
  if (error.fields.mediaId) return 'new.perhaps';
  return error.code === 'NO_ANSWER' ? 'new.noAnswer' : 'new.failed';
}
