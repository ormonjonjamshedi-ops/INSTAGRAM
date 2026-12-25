// "Block this person?"
import { useTranslation } from 'react-i18next';
import { ConfirmDialog } from '../../shared/ui/confirm-dialog';
import type { Card } from '../follow/api';
import { useBlock } from './api';

export function BlockDialog({ person, onClose }: { person: Pick<Card, 'id' | 'username'>; onClose: () => void }) {
  const { t } = useTranslation('moderation');
  const { mutate, isPending, isError } = useBlock(person.id, 'PUT');
  return (
    <ConfirmDialog title={t('block.question', { name: person.username })} text={t('block.about')} yes={t('block.yes')} cancel={t('cancel')}
      close={t('close')} error={isError && t('failed')} isPending={isPending} onYes={() => mutate()} onClose={onClose} />
  );
}
