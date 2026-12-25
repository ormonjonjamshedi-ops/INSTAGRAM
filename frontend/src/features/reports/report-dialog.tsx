// The window of a report: four reasons, then "thank you". A post, a reel, a comment and a profile all use it.
import { useMutation } from '@tanstack/react-query';
import { CircleCheck } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { api, ApiError } from '../../shared/api/client';
import { mainButton } from '../../shared/ui/button-style';
import { Dialog } from '../../shared/ui/dialog';
import { MenuLine } from '../../shared/ui/menu-line';

export type ReportKind = 'POST' | 'COMMENT' | 'USER';
export const reasons = ['SPAM', 'ABUSE', 'INAPPROPRIATE', 'OTHER'] as const;
export type ReportReason = (typeof reasons)[number];

const questions = { POST: 'report.post', COMMENT: 'report.comment', USER: 'report.user' } as const;

export function ReportDialog({ kind, id, onClose }: { kind: ReportKind; id: string; onClose: () => void }) {
  const { t } = useTranslation('moderation');
  const { mutate, isPending, isSuccess, error } = useMutation({
    mutationFn: (reason: ReportReason) => api('/reports', { method: 'POST', body: { kind, id, reason } }),
  });
  const isGone = error instanceof ApiError && error.status === 404;

  return (
    <Dialog title={t('report.open')} close={t('close')} onClose={onClose}>
      {isSuccess ? (
        <div role="status" className="flex flex-col items-center gap-3 p-6 text-center text-sm">
          <CircleCheck aria-hidden className="size-12 text-accent" />
          <p className="text-base font-semibold">{t('report.thanks')}</p>
          <p className="text-muted">{t('report.thanksAbout')}</p>
          <button type="button" onClick={onClose} className={mainButton}>{t('report.done')}</button>
        </div>
      ) : (
        <div className="overflow-y-auto p-2">
          <p className="px-3 pt-2 font-semibold">{t(questions[kind])}</p>
          <p className="px-3 pt-1 pb-2 text-sm text-muted">{t('report.about')}</p>
          {reasons.map((reason) => (
            <MenuLine key={reason} isDisabled={isPending} onPress={() => mutate(reason)}>{t(`reasons.${reason}`)}</MenuLine>
          ))}
          {isPending && <p role="status" className="px-3 py-2 text-sm text-muted">{t('report.sending')}</p>}
          {error && <p role="alert" className="px-3 py-2 text-sm font-semibold">{t(isGone ? 'report.gone' : 'failed')}</p>}
        </div>
      )}
    </Dialog>
  );
}
