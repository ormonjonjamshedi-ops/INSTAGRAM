// The files in the form of a post: choosing, the tiles, and what went wrong.
import { CircleAlert, Images } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { mainButton } from '../../shared/ui/button-style';
import { EmptyState } from '../../shared/ui/empty-state';
import { FileTile } from './file-tile';
import { MAX_FILES, type usePostFiles } from './use-post-files';

export function FileList({ list }: { list: ReturnType<typeof usePostFiles> }) {
  const { t } = useTranslation('pages');
  const { files, add, move, remove, retry } = list;
  return (
    <>
      <Problems {...list} />
      {files.length === 0 ? (
        <div className="flex min-h-[45dvh] items-center justify-center px-4">
          <EmptyState icon={Images} heading="h2" title={t('create.place')}>
            <ChooseFiles onChoose={add} />
          </EmptyState>
        </div>
      ) : (
        <div className="flex flex-col items-center gap-6 p-4">
          <ul className="grid w-full grid-cols-2 gap-4 sm:grid-cols-3">
            {files.map((item, i) => (
              <FileTile key={item.key} item={item} isFirst={i === 0} isLast={i === files.length - 1}
                onMove={(step) => move(item.key, step)} onRemove={() => remove(item.key)} onRetry={() => retry(item.key)} />
            ))}
          </ul>
          <ChooseFiles onChoose={add} />
        </div>
      )}
    </>
  );
}

function ChooseFiles({ onChoose }: { onChoose: (files: File[]) => void }) {
  const { t } = useTranslation('media');
  return (
    <label className={`${mainButton} has-disabled:cursor-not-allowed has-disabled:opacity-50 has-focus-visible:outline-2 has-focus-visible:outline-offset-2`}>
      {t('choose')}
      <FileInput onChoose={onChoose} />
    </label>
  );
}

/** It is not seen itself: put it into a <label> that looks like a button. */
export function FileInput({ onChoose }: { onChoose: (files: File[]) => void }) {
  return (
    <input type="file" multiple accept="image/jpeg,image/png,image/webp,video/mp4,video/webm,video/quicktime,.mov" className="sr-only"
      onChange={(event) => {
        onChoose([...(event.target.files ?? [])]);
        event.target.value = ''; // the same file can be chosen again
      }} />
  );
}

type ProblemsProps = Pick<ReturnType<typeof usePostFiles>, 'files' | 'refused' | 'isTooMany'>;

/** Why some files were not taken. */
export function Problems({ files, refused, isTooMany }: ProblemsProps) {
  const { t, i18n } = useTranslation('media');
  const extra = files.length - MAX_FILES; // possible only in an edit: old and new files together
  if (refused.length === 0 && !isTooMany && extra <= 0) return null;
  return (
    <div role="alert" className="flex gap-2 border-b border-border bg-surface px-4 py-3 text-sm">
      <CircleAlert aria-hidden className="size-5 shrink-0" />
      <div className="min-w-0 space-y-1 wrap-anywhere">
        {extra > 0 && <p>{t('post:form.tooMany', { max: MAX_FILES, extra })}</p>}
        {isTooMany && <p>{t('tooMany')}</p>}
        {refused.map(({ name, error }, i) => (
          <p key={i}>{name}: {t(i18n.exists(`media:errors.${error}`) ? `errors.${error}` : 'errors.UNKNOWN')}</p>
        ))}
      </div>
    </div>
  );
}
