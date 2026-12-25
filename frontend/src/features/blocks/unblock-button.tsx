import { useTranslation } from 'react-i18next';
import { mainButton, quietButton } from '../../shared/ui/button-style';
import type { Card } from '../follow/api';
import { useBlock } from './api';

export function UnblockButton({ person, isMain = false }: { person: Pick<Card, 'id' | 'username'>; isMain?: boolean }) {
  const { t } = useTranslation('moderation');
  const { mutate, isPending, isError } = useBlock(person.id, 'DELETE');
  return (
    <div className="shrink-0">
      <button type="button" disabled={isPending} aria-label={t('block.undoFor', { name: person.username })} onClick={() => mutate()}
        className={isMain ? mainButton : quietButton}>
        {t('block.undo')}
      </button>
      {isError && <p role="alert" className="mt-1 text-xs text-muted">{t('failed')}</p>}
    </div>
  );
}
