// "New message": find a person and open the conversation with him.
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { mainButton } from '../../shared/ui/button-style';
import { Dialog } from '../../shared/ui/dialog';
import { chatPath, useOpenConversation } from './api';
import { FindPeople } from './find-people';

export function NewChat({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation('messages');
  const router = useRouter();
  const [text, setText] = useState('');
  const { mutate, isPending, isError } = useOpenConversation((id) => {
    onClose();
    router.push(chatPath(id));
  });
  return (
    <Dialog title={t('new')} close={t('close')} onClose={onClose}>
      <FindPeople text={text} onText={setText} action={(person) => (
        <button type="button" disabled={isPending} aria-label={t('writeTo', { name: person.username })} onClick={() => mutate(person.id)} className={mainButton}>
          {t('choose')}
        </button>
      )} />
      {isError && <p role="alert" className="border-t border-border p-3 text-center text-sm">{t('openFailed')}</p>}
    </Dialog>
  );
}
