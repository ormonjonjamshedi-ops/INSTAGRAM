import { useTranslation } from 'react-i18next';
import { useServerStatus } from './use-server-status';

export function ServerStatusBanner() {
  const { t } = useTranslation('shell');
  const { state, retry } = useServerStatus();
  if (state !== 'waking' && state !== 'failed') return null;
  return (
    <div role="status" className="mb-4 flex items-center justify-between gap-3 rounded-lg border border-border bg-surface p-3">
      <span>{t(state === 'waking' ? 'server.waking' : 'server.failed')}</span>
      {state === 'failed' && (
        <button type="button" className="cursor-pointer font-semibold text-accent" onClick={retry}>
          {t('server.retry')}
        </button>
      )}
    </div>
  );
}
