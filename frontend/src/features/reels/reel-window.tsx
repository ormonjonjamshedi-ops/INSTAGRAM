// A small window over a reel: from the bottom on a phone, in the middle on a computer.
import { ArrowLeft, X } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { FullDialog } from '../../shared/ui/full-dialog';

const place = 'mt-auto mb-0 w-full overflow-hidden rounded-t-2xl border border-border backdrop:backdrop-brightness-50 md:m-auto md:w-[min(26rem,90vw)] md:rounded-2xl';

type WindowProps = { title: string; onClose: () => void; onBack?: () => void; height?: string; footer?: ReactNode; children: ReactNode };

export function SmallWindow({ title, onClose, onBack, height = '', footer, children }: WindowProps) {
  const { t } = useTranslation('reels');
  return (
    <FullDialog label={title} onClose={onClose} className={`${place} ${height}`} closesOutside>
      <div className="flex h-full flex-col">
        <span aria-hidden className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-border md:hidden" />
        <header className={`flex items-center gap-1 border-b border-border py-2 pr-2 ${onBack ? 'pl-2' : 'pl-4'}`}>
          {onBack && (
            <button type="button" aria-label={t('back')} title={t('back')} onClick={onBack} className="cursor-pointer p-2 hover:opacity-70">
              <ArrowLeft aria-hidden className="size-5" />
            </button>
          )}
          <h2 className="flex-1 font-semibold">{title}</h2>
          <button type="button" aria-label={t('close')} title={t('close')} onClick={onClose} className="cursor-pointer p-2 hover:opacity-70">
            <X aria-hidden className="size-5" />
          </button>
        </header>
        <div className="flex-1 overflow-y-auto overscroll-contain px-4 py-2 pb-[max(0.75rem,env(safe-area-inset-bottom))]">{children}</div>
        {footer && <footer className="border-t border-border px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">{footer}</footer>}
      </div>
    </FullDialog>
  );
}
