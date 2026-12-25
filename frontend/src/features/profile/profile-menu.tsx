// The "…" button in the profile of another person: "Block" and "Report".
import { Ban, Ellipsis, Flag } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Dialog } from '../../shared/ui/dialog';
import { MenuLine } from '../../shared/ui/menu-line';
import { BlockDialog } from '../blocks/block-dialog';
import type { Card } from '../follow/api';
import { ReportDialog } from '../reports/report-dialog';

export function ProfileMenu({ person }: { person: Pick<Card, 'id' | 'username'> }) {
  const { t } = useTranslation('moderation');
  const [opened, setOpened] = useState<'menu' | 'block' | 'report' | null>(null);
  const close = () => setOpened(null);
  return (
    <>
      <button type="button" aria-label={t('menu')} title={t('menu')} onClick={() => setOpened('menu')} className="cursor-pointer p-1.5 hover:opacity-70">
        <Ellipsis aria-hidden className="size-6" />
      </button>
      {opened === 'menu' && (
        <Dialog title={person.username} close={t('close')} onClose={close}>
          <div className="p-2">
            <MenuLine icon={Ban} onPress={() => setOpened('block')}>{t('block.open')}</MenuLine>
            <MenuLine icon={Flag} onPress={() => setOpened('report')}>{t('report.open')}</MenuLine>
          </div>
        </Dialog>
      )}
      {opened === 'block' && <BlockDialog person={person} onClose={close} />}
      {opened === 'report' && <ReportDialog kind="USER" id={person.id} onClose={close} />}
    </>
  );
}
