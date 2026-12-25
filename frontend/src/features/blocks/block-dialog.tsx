// "Block this person?" Nothing happens before the second press.
import { useTranslation } from 'react-i18next';
import { mainButton, quietButton } from '../../shared/ui/button-style';
import { Dialog } from '../../shared/ui/dialog';
import type { Card } from '../follow/api';
import { useBlock } from './api';

export function BlockDialog({ person, onClose }: { person: Pick<Card, 'id' | 'username'>; onClose: () => void }) {
  const { t } = useTranslation('moderation');
  const { mutate, isPending, isError } = useBlock(person.id, 'PUT');
  return (
    <Dialog title={t('block.question', { name: person.username })} close={t('close')} onClose={onClose}>
      <div className="flex flex-col gap-4 overflow-y-auto p-4 text-sm">
        <p className="text-muted">{t('block.about')}</p>
        {isError && <p role="alert" className="font-semibold">{t('failed')}</p>}
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" disabled={isPending} onClick={onClose} className={quietButton}>{t('cancel')}</button>
          <button type="button" disabled={isPending} onClick={() => mutate()} className={mainButton}>{t('block.yes')}</button>
        </div>
      </div>
    </Dialog>
  );
}
