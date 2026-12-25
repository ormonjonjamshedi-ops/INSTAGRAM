// The "…" button of somebody else's post. It opens a menu with "Report".
import { Ellipsis, Flag } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Dialog } from '../../shared/ui/dialog';
import { MenuLine } from '../../shared/ui/menu-line';
import { ReportDialog } from './report-dialog';

export function ReportButton({ postId }: { postId: string }) {
  const { t } = useTranslation('moderation');
  const [opened, setOpened] = useState<'menu' | 'report' | null>(null);
  const close = () => setOpened(null);
  return (
    <>
      <button type="button" aria-label={t('menu')} title={t('menu')} onClick={() => setOpened('menu')} className="shrink-0 cursor-pointer hover:opacity-70">
        <Ellipsis aria-hidden className="size-5" />
      </button>
      {opened === 'menu' && (
        <Dialog title={t('menu')} close={t('close')} onClose={close}>
          <div className="p-2"><MenuLine icon={Flag} onPress={() => setOpened('report')}>{t('report.open')}</MenuLine></div>
        </Dialog>
      )}
      {opened === 'report' && <ReportDialog kind="POST" id={postId} onClose={close} />}
    </>
  );
}
