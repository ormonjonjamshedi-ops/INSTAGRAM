'use client';

// /admin/reports: what people have reported. Only for the admin, for others the page does not exist.
import { useQueryClient } from '@tanstack/react-query';
import { Flag, LoaderCircle } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ApiError } from '../../shared/api/client';
import { quietButton } from '../../shared/ui/button-style';
import { ConfirmDialog } from '../../shared/ui/confirm-dialog';
import { EmptyState } from '../../shared/ui/empty-state';
import { NotFoundPage } from '../../shell/not-found-page';
import { useMe } from '../auth/use-me';
import { useDecide, useReports, type Box, type Decision, type ReportView } from './api';
import { ReportCard } from './report-card';

const boxes: Box[] = ['new', 'closed'];

export function ReportsPage() {
  const me = useMe();
  if (!me) return null;
  return me.isAdmin ? <Reports /> : <NotFoundPage />;
}

function Reports() {
  const { t } = useTranslation('moderation');
  const [box, setBox] = useState<Box>('new');
  return (
    <section className="mx-auto max-w-[560px]">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">{t('admin.reports')}</h1>
        <Link href="/admin/banned" className={quietButton}>{t('admin.banned')}</Link>
      </div>
      <div role="tablist" aria-label={t('admin.reports')} className="mb-4 flex border-b border-border">
        {boxes.map((name) => (
          <button key={name} type="button" role="tab" aria-selected={name === box} aria-controls="reports-panel" onClick={() => setBox(name)}
            className={`-mb-px flex-1 cursor-pointer border-b-2 py-3 text-sm font-semibold ${name === box ? 'border-text' : 'border-transparent text-muted'}`}>
            {t(`admin.box.${name}`)}
          </button>
        ))}
      </div>
      <div id="reports-panel" role="tabpanel" aria-label={t(`admin.box.${box}`)}><ReportList key={box} box={box} /></div>
    </section>
  );
}

function ReportList({ box }: { box: Box }) {
  const { t } = useTranslation('moderation');
  const client = useQueryClient();
  const list = useReports(box);
  const decide = useDecide();
  const [asked, setAsked] = useState<{ report: ReportView; decision: 'delete' | 'ban' } | null>(null);
  const [notice, setNotice] = useState<'closed' | 'gone' | null>(null);

  function send(report: ReportView, decision: Decision) {
    setNotice(null);
    decide.mutate({ id: report.id, decision }, {
      onSuccess: () => setAsked(null),
      onError: (error) => {
        const status = error instanceof ApiError ? error.status : 0;
        if (status !== 404 && status !== 409) return; // the window stays open with the error
        setNotice(status === 409 ? 'closed' : 'gone');
        setAsked(null);
        void client.invalidateQueries({ queryKey: ['reports'] });
      },
    });
  }
  function ask(report: ReportView, decision: Decision) {
    decide.reset(); // forget the old error
    if (decision === 'reject') send(report, decision);
    else setAsked({ report, decision });
  }

  const hasFailed = decide.isError && !notice;
  const top = (notice || (hasFailed && !asked)) && (
    <p role="alert" className="mb-4 rounded-lg bg-surface p-3 text-sm font-semibold">{t(notice ? `admin.notice.${notice}` : 'failed')}</p>
  );

  if (!list.items && list.error) {
    return (
      <div role="alert" className="flex flex-col items-center gap-3 py-8 text-center text-muted">
        {t('admin.failed')}
        <button type="button" className={quietButton} onClick={list.retry}>{t('admin.retry')}</button>
      </div>
    );
  }
  if (!list.items) {
    return (
      <p role="status" className="flex items-center justify-center gap-3 py-8 text-muted">
        <LoaderCircle aria-hidden className="size-5 animate-spin" />
        {t('admin.loading')}
      </p>
    );
  }
  return (
    <>
      {top}
      {list.items.length === 0 && <EmptyState icon={Flag} heading="h2" title={t(`admin.empty.${box}`)} />}
      <ul className="flex flex-col gap-4">
        {list.items.map((report) => (
          <li key={report.id}><ReportCard report={report} isPending={decide.isPending} onDecide={(decision) => ask(report, decision)} /></li>
        ))}
      </ul>
      {list.error && <p role="alert" className="py-2 text-center text-sm text-muted">{t('admin.failed')}</p>}
      {list.hasMore && (
        <button type="button" disabled={list.isLoadingMore} onClick={list.loadMore} className={`my-4 w-full ${quietButton}`}>{t('admin.more')}</button>
      )}
      {asked && (
        <ConfirmDialog title={t(`admin.${asked.decision}.question`, { name: asked.report.accused.username })} text={t(`admin.${asked.decision}.about`)}
          yes={t(`admin.${asked.decision}.open`)} cancel={t('cancel')} close={t('close')} error={hasFailed && t('failed')}
          isPending={decide.isPending} onYes={() => send(asked.report, asked.decision)} onClose={() => setAsked(null)} />
      )}
    </>
  );
}
