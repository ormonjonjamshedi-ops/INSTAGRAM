// Переключатель «Закрытый аккаунт» в настройках.
import { useTranslation } from 'react-i18next';
import { quietButton } from '../../shared/ui/button-style';
import { usePrivacy, useSetPrivacy } from './api';
import { ActionError } from './follow-button';

export function PrivacySwitch() {
  const { t } = useTranslation('follow');
  const { data, isError, refetch } = usePrivacy();
  const save = useSetPrivacy();

  if (!data && isError) {
    return (
      <div role="alert" className="mb-10 flex items-center justify-between gap-3 text-sm text-muted">
        {t('privacy.failed')}
        <button type="button" className={quietButton} onClick={() => void refetch()}>{t('retry')}</button>
      </div>
    );
  }

  const isPrivate = data?.isPrivate ?? false;
  return (
    <div className="mb-10">
      <div className="flex items-center justify-between gap-4">
        <span id="privacy-name" className="font-semibold">{t('privacy.title')}</span>
        <button type="button" role="switch" aria-checked={isPrivate} aria-labelledby="privacy-name" aria-describedby="privacy-text"
          disabled={!data || save.isPending} onClick={() => save.mutate({ isPrivate: !isPrivate })}
          className={`h-7 w-12 shrink-0 cursor-pointer rounded-full border border-border p-0.5 transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${isPrivate ? 'bg-accent' : 'bg-surface'}`}>
          <span className={`block size-5 rounded-full transition-transform ${isPrivate ? 'translate-x-5 bg-on-accent' : 'bg-muted'}`} />
        </button>
      </div>
      <p id="privacy-text" className="mt-2 text-sm text-muted">{t(isPrivate ? 'privacy.closed' : 'privacy.open')}</p>
      {save.isError && <ActionError />}
    </div>
  );
}
