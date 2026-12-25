// The "…" button of a comment. It opens a small window with "Report" and "Delete".
import { Ellipsis } from 'lucide-react';
import { useState, type KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';

type CommentMenuProps = { onReport?: () => void; onDelete?: () => void }; // no function, no button

export function CommentMenu({ onReport, onDelete }: CommentMenuProps) {
  const { t } = useTranslation(['comments', 'moderation']);
  const [isOpen, setIsOpen] = useState(false);

  function closeOnEscape(event: KeyboardEvent) {
    if (event.key !== 'Escape' || !isOpen) return;
    event.preventDefault(); // the window with the comments stays open
    setIsOpen(false);
  }

  return (
    <div className="relative" onKeyDown={closeOnEscape}>
      <button type="button" aria-label={t('menu')} title={t('menu')} aria-expanded={isOpen} onClick={() => setIsOpen(!isOpen)}
        className="block cursor-pointer px-1 hover:opacity-70">
        <Ellipsis aria-hidden className="size-4" />
      </button>
      {isOpen && (
        <>
          {/* An invisible layer over the whole page: a click on it closes the window. */}
          <div data-testid="comment-menu-backdrop" className="fixed inset-0 z-10" onClick={() => setIsOpen(false)} />
          {/* Beside the button: above or below it, the edge of the list would cut it at the first or the last comment. */}
          <div className="absolute top-1/2 right-full z-10 mr-1 -translate-y-1/2 rounded-lg border border-border bg-bg p-1 shadow-xl">
            {onReport && <button type="button" onClick={() => { setIsOpen(false); onReport(); }} className={line}>{t('moderation:report.open')}</button>}
            {onDelete && <button type="button" onClick={onDelete} className={line}>{t('deleting.open')}</button>}
          </div>
        </>
      )}
    </div>
  );
}

const line = 'block w-full cursor-pointer rounded-md px-2.5 py-2 text-left text-sm font-semibold whitespace-nowrap text-text hover:bg-surface';
