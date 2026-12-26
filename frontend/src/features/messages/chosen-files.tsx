// The chosen photos and videos above the field: how many times they can be opened, and "send".
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { mainButton } from '../../shared/ui/button-style';
import { FileTiles } from './attached-files';
import type { FileSending } from './use-file-sending';

export function ChosenFiles({ files, onSend }: { files: FileSending; onSend: () => void }) {
  const { t } = useTranslation('messages');
  const [isOnce, setIsOnce] = useState(false);
  return (
    <div className="mb-2 rounded-2xl border border-border p-3">
      <FileTiles items={files.chosen} onRemove={files.take} onRetry={files.retry} />
      <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
        <div role="radiogroup" aria-label={t('once.question')} className="flex rounded-full bg-surface p-1 text-sm">
          {[false, true].map((value) => (
            <label key={String(value)} className={`cursor-pointer rounded-full px-3 py-1 has-focus-visible:outline-2 ${isOnce === value ? 'bg-bg font-semibold shadow-sm' : 'text-muted'}`}>
              <input type="radio" name="times" checked={isOnce === value} onChange={() => setIsOnce(value)} className="sr-only" />
              {t(value ? 'once.one' : 'once.many')}
            </label>
          ))}
        </div>
        <button type="button" className={mainButton} onClick={() => {
          files.sendChosen(isOnce);
          onSend();
        }}>
          {t('share.send', { number: files.chosen.length })}
        </button>
      </div>
      {isOnce && <p className="pt-2 text-xs text-muted">{t('once.hint')}</p>}
    </div>
  );
}
