// The message above the page while the server is waking up or does not answer.
import { LoaderCircle, WifiOff } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useServerStatus } from './use-server-status';

const boxStyle = 'mx-auto mb-4 flex max-w-[470px] items-center gap-3 rounded-xl bg-surface px-4 py-3 text-sm';

export function ServerStatusBanner() {
  const { t } = useTranslation('shell');
  const { state, retry } = useServerStatus();

  if (state === 'waking') {
    return (
      <div role="status" className={boxStyle}>
        <LoaderCircle aria-hidden className="size-5 animate-spin text-muted" />
        <span>{t('server.waking')}</span>
      </div>
    );
  }

  if (state === 'failed') {
    return (
      <div role="status" className={boxStyle}>
        <WifiOff aria-hidden className="size-5 text-muted" />
        <span>{t('server.failed')}</span>
        <button type="button" className="ml-auto cursor-pointer font-semibold text-accent hover:opacity-70" onClick={retry}>
          {t('server.retry')}
        </button>
      </div>
    );
  }

  return null; // everything is fine: show nothing
}
