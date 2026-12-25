// The "…" button of a comment. It opens a small window with "Delete".
import { Ellipsis } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

export function CommentMenu({ onDelete }: { onDelete: () => void }) {
  const { t } = useTranslation('comments');
  const [isOpen, setIsOpen] = useState(false);

  function closeOnEscape(key: string) {
    if (key === 'Escape') setIsOpen(false);
  }

  return (
    <div className="relative" onKeyDown={(event) => closeOnEscape(event.key)}>
      <button type="button" aria-label={t('menu')} title={t('menu')} aria-expanded={isOpen} onClick={() => setIsOpen(!isOpen)}
        className="block cursor-pointer px-1 hover:opacity-70">
        <Ellipsis aria-hidden className="size-4" />
      </button>
      {isOpen && (
        <>
          {/* An invisible layer over the whole page: a click on it closes the window. */}
          <div data-testid="comment-menu-backdrop" className="fixed inset-0 z-10" onClick={() => setIsOpen(false)} />
          {/* Above the button: below it, the last comment on a phone would open it outside the screen. */}
          <div className="absolute right-0 bottom-full z-10 mb-1 rounded-lg border border-border bg-bg p-1 shadow-xl">
            <button type="button" onClick={onDelete}
              className="cursor-pointer rounded-md px-3 py-2 text-sm font-semibold whitespace-nowrap text-text hover:bg-surface">
              {t('deleting.open')}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
