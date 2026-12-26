// One chosen file: the picture, what is happening with it, and the buttons.
import { ChevronLeft, ChevronRight, CircleAlert, X } from 'lucide-react';
import type { MouseEvent } from 'react';
import { flushSync } from 'react-dom';
import { useTranslation } from 'react-i18next';
import type { UploadItem } from '../media/use-upload-list';

type FileTileProps = {
  item: UploadItem;
  isFirst: boolean;
  isLast: boolean;
  onMove: (step: 1 | -1) => void;
  onRemove: () => void;
  onRetry: () => void;
  isOpen?: boolean; // the big picture shows this file
  onOpen?: () => void; // without it the small picture is the only one
};

export function FileTile({ item, isFirst, isLast, onMove, onRemove, onRetry, isOpen = false, onOpen }: FileTileProps) {
  const { t } = useTranslation('media');
  const { name, state } = item;
  return (
    <li aria-label={name} className="flex min-w-0 flex-col gap-1">
      <div className={`relative aspect-square overflow-hidden rounded-lg border bg-surface ${isOpen ? 'border-text' : 'border-border'}`}>
        {onOpen ? (
          <button type="button" aria-label={t('post:form.open', { name })} aria-pressed={isOpen} onClick={onOpen} className="block size-full cursor-pointer">
            <Picture item={item} isSmall />
          </button>
        ) : <Picture item={item} />}
        <button type="button" onClick={onRemove} aria-label={t('remove', { name })}
          className="absolute top-1.5 right-1.5 cursor-pointer rounded-full bg-bg p-1.5 text-text hover:opacity-70">
          <X aria-hidden className="size-4" />
        </button>
      </div>
      <div className="flex items-center gap-1">
        <p className="min-w-0 flex-1 truncate text-sm" title={name}>{name}</p>
        <MoveButton icon={ChevronLeft} label={t('post:form.earlier', { name })} isOff={isFirst} onPress={() => onMove(-1)} />
        <MoveButton icon={ChevronRight} label={t('post:form.later', { name })} isOff={isLast} onPress={() => onMove(1)} />
      </div>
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

type MoveButtonProps = { icon: typeof ChevronLeft; label: string; isOff: boolean; onPress: () => void };

function MoveButton({ icon: Icon, label, isOff, onPress }: MoveButtonProps) {
  function press({ currentTarget }: MouseEvent<HTMLButtonElement>) {
    flushSync(onPress); // move the tile now, not a moment later
    currentTarget.focus(); // the browser forgets the focus of a moved button, but the next press needs it
  }
  // aria-disabled and not disabled: a disabled button would lose the focus at the end of the list.
  return (
    <button type="button" aria-label={label} title={label} aria-disabled={isOff} onClick={press}
      className="cursor-pointer rounded-full border border-border p-1 hover:bg-surface aria-disabled:cursor-default aria-disabled:opacity-30">
      <Icon aria-hidden className="size-4" />
    </button>
  );
}

type PictureProps = {
  item: UploadItem;
  isSmall?: boolean; // a video without the player
  isWhole?: boolean; // the photo is not cut
};

export function Picture({ item: { name, kind, previewUrl, media }, isSmall = false, isWhole = false }: PictureProps) {
  const { t } = useTranslation('media');
  if (kind === 'photo') return <img src={previewUrl} alt="" draggable={false} className={`size-full ${isWhole ? 'object-contain' : 'object-cover'}`} />;
  if (!media) return <video src={previewUrl} aria-hidden muted playsInline preload="metadata" className="size-full object-cover opacity-50" />;
  if (isSmall) return <video src={media.url} aria-hidden tabIndex={-1} muted playsInline preload="metadata" className="size-full object-cover" />;
  return <video src={media.url} aria-label={t('video', { name })} controls playsInline preload="metadata" className="size-full object-contain" />;
}

export function StateText({ item: { kind, state, progress, error } }: { item: UploadItem }) {
  const { t } = useTranslation('media');
  if (state === 'failed') return t(error === 'NO_ANSWER' ? 'errors.NO_ANSWER' : 'errors.UNKNOWN');
  if (state === 'preparing' && kind === 'video') return t('state.percent', { percent: Math.floor(progress * 100) });
  return t(`state.${state}`);
}
