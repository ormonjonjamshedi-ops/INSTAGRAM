// "Message" in the profile of a person: opens our conversation.
import { useRouter } from 'next/navigation';
import { useTranslation } from 'react-i18next';
import { quietButton } from '../../shared/ui/button-style';
import { chatPath, useOpenConversation } from './api';

export function MessageButton({ personId }: { personId: string }) {
  const { t } = useTranslation('messages');
  const router = useRouter();
  const { mutate, isPending, isError } = useOpenConversation((id) => router.push(chatPath(id)));
  return (
    <div>
      <button type="button" disabled={isPending} onClick={() => mutate(personId)} className={quietButton}>{t('write')}</button>
      {isError && <p role="alert" className="mt-1 text-xs text-muted">{t('openFailed')}</p>}
    </div>
  );
}
