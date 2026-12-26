// "New message": find a person and open the conversation with him.
import { ChevronRight, Users } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { mainButton } from '../../shared/ui/button-style';
import { Dialog } from '../../shared/ui/dialog';
import { chatPath, useOpenConversation } from './api';
import { FindPeople } from './find-people';
import { NewGroup } from './new-group';

export function NewChat({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation('messages');
  const router = useRouter();
  const [text, setText] = useState('');
  const [isGroup, setIsGroup] = useState(false);
  const { mutate, isPending, isError } = useOpenConversation((id) => {
    onClose();
    router.push(chatPath(id));
  });
  if (isGroup) return <NewGroup onClose={onClose} />;
  return (
    <Dialog title={t('new')} close={t('close')} onClose={onClose}>
      <button type="button" onClick={() => setIsGroup(true)} className="flex cursor-pointer items-center gap-3 border-b border-border px-4 py-3 text-sm font-semibold hover:bg-surface">
        <Users aria-hidden className="size-6" />
        <span className="flex-1 text-left">{t('group.new')}</span>
        <ChevronRight aria-hidden className="size-5 text-muted" />
      </button>
      <FindPeople text={text} onText={setText} action={(person) => (
        <button type="button" disabled={isPending} aria-label={t('writeTo', { name: person.username })} onClick={() => mutate(person.id)} className={mainButton}>
          {t('choose')}
        </button>
      )} />
      {isError && <p role="alert" className="border-t border-border p-3 text-center text-sm">{t('openFailed')}</p>}
    </Dialog>
  );
}
