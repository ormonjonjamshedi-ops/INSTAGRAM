// "New group": its name and its people.
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { mainButton } from '../../shared/ui/button-style';
import { Dialog } from '../../shared/ui/dialog';
import type { Card } from '../follow/api';
import { chatPath } from './api';
import { groupError, MAX_NAME, MAX_OTHERS, MIN_OTHERS, useCreateGroup } from './groups-api';
import { PickPeople } from './pick-people';

export function NewGroup({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation('messages');
  const router = useRouter();
  const [name, setName] = useState('');
  const [people, setPeople] = useState<Card[]>([]);
  const { mutate, isPending, error } = useCreateGroup((id) => {
    onClose();
    router.push(chatPath(id));
  });
  const isReady = name.trim() !== '' && people.length >= MIN_OTHERS;
  return (
    <Dialog title={t('group.new')} close={t('close')} onClose={onClose}>
      <input value={name} onChange={(event) => setName(event.target.value)} maxLength={MAX_NAME} autoComplete="off" aria-label={t('group.name')} placeholder={t('group.name')}
        className="border-b border-border bg-bg px-4 py-3 text-base outline-none! placeholder:text-muted focus-visible:border-accent" />
      <PickPeople chosen={people} onChange={setPeople} max={MAX_OTHERS} />
      <footer className="border-t border-border p-3 text-center text-sm">
        {error && <p role="alert" className="pb-2">{t(`group.errors.${groupError(error)}`)}</p>}
        {!isReady && <p className="pb-2 text-xs text-muted">{t('group.need', { number: MIN_OTHERS })}</p>}
        <button type="button" disabled={!isReady || isPending} onClick={() => mutate({ name: name.trim(), people })} className={`w-full ${mainButton}`}>
          {isPending ? t('group.making') : t('group.make')}
        </button>
      </footer>
    </Dialog>
  );
}
