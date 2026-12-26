// The files in the form of a post: the empty place, the open file and the small pictures under it.
import { ChevronLeft, ChevronRight, Images } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { mainButton, quietButton } from '../../shared/ui/button-style';
import { ChooseFiles } from './file-list';
import { FileTile, Picture } from './file-tile';
import type { usePostFiles } from './use-post-files';

type PostFilesProps = { list: ReturnType<typeof usePostFiles>; isReel: boolean };

export function PostFiles({ list, isReel }: PostFilesProps) {
  const { t } = useTranslation('post');
  const { files, add, move, remove, retry } = list;
  const [openKey, setOpenKey] = useState('');
  const [lastPlace, setLastPlace] = useState(0);

  if (files.length === 0) {
    return (
      <div className="flex min-h-[55dvh] flex-col items-center justify-center gap-5 px-4 py-10 text-center">
        <Images aria-hidden className="size-20" strokeWidth={1} />
        {/* A phone has no mouse to drag with. */}
        <h2 className="hidden text-xl md:block">{t(isReel ? 'form.dropReel' : 'form.drop')}</h2>
        <p className="text-sm text-muted">{t(isReel ? 'form.aboutReel' : 'form.about')}</p>
        <ChooseFiles onChoose={add} look={mainButton} onlyVideo={isReel} />
      </div>
    );
  }

  // The open file was removed: the one that stands in its place now is open.
  const found = files.findIndex((file) => file.key === openKey);
  const place = found >= 0 ? found : Math.min(lastPlace, files.length - 1);
  const file = files[place]!;
  function open(next: number) {
    setOpenKey(files[next]!.key);
    setLastPlace(next);
  }
  const arrow = 'absolute top-1/2 -translate-y-1/2 cursor-pointer rounded-full bg-bg p-1.5 text-text hover:opacity-70';

  return (
    <div className="flex min-w-0 flex-col">
      <div className="relative flex aspect-square w-full items-center justify-center overflow-hidden bg-surface">
        <Picture key={file.key} item={file} isWhole />
        {files.length > 1 && (
          <>
            <p data-place className="absolute top-3 right-3 rounded-full bg-bg px-2.5 py-1 text-xs">{t('position', { number: place + 1, total: files.length })}</p>
            {place > 0 && (
              <button type="button" aria-label={t('previous')} onClick={() => open(place - 1)} className={`left-2 ${arrow}`}><ChevronLeft aria-hidden className="size-5" /></button>
            )}
            {place < files.length - 1 && (
              <button type="button" aria-label={t('next')} onClick={() => open(place + 1)} className={`right-2 ${arrow}`}><ChevronRight aria-hidden className="size-5" /></button>
            )}
          </>
        )}
      </div>
      <div className="flex flex-col items-start gap-4 border-t border-border p-3">
        <ul className="grid w-full grid-cols-3 gap-3 sm:grid-cols-4">
          {files.map((item, i) => (
            <FileTile key={item.key} item={item} isFirst={i === 0} isLast={i === files.length - 1} isOpen={i === place} onOpen={() => open(i)}
              onMove={(step) => { open(place); move(item.key, step); }} onRemove={() => { setLastPlace(place); remove(item.key); }} onRetry={() => retry(item.key)} />
          ))}
        </ul>
        {!isReel && <ChooseFiles onChoose={add} look={quietButton} />}
      </div>
    </div>
  );
}
