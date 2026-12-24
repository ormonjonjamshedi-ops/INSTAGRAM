'use client';

// Люди, которые просят подписаться на меня. Страница открывается из уведомлений.
import { ArrowLeft, UserPlus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import Link from 'next/link';
import { mainButton, quietButton } from '../../shared/ui/button-style';
import { EmptyState } from '../../shared/ui/empty-state';
import { useAnswerRequest, useRequests, type Card } from '../follow/api';
import { ActionError } from '../follow/follow-button';
import { PeopleList } from '../follow/people-list';

export function RequestsPage() {
  const { t } = useTranslation(['pages', 'shell']);
  const list = useRequests();
  const back = t('shell:menu.notifications');
  return (
    <>
      <div className="mb-4 flex items-center gap-3">
        <Link href="/notifications" aria-label={back} title={back} className="rounded-full p-1.5 hover:bg-surface">
          <ArrowLeft aria-hidden className="size-6" />
        </Link>
        <h1 className="text-2xl font-bold">{t('shell:menu.requests')}</h1>
      </div>
      <PeopleList list={list} empty={<EmptyState icon={UserPlus} heading="h2" title={t('requests.empty')} />}
        action={(person) => <AnswerButtons person={person} />} />
    </>
  );
}

function AnswerButtons({ person }: { person: Card }) {
  const { t } = useTranslation('follow');
  const { mutate, isPending, isError } = useAnswerRequest(person.id);
  return (
    <div className="shrink-0">
      <div className="flex gap-2">
        <button type="button" disabled={isPending} aria-label={`${t('accept')}: ${person.username}`} onClick={() => mutate('accept')} className={mainButton}>
          {t('accept')}
        </button>
        <button type="button" disabled={isPending} aria-label={`${t('reject')}: ${person.username}`} onClick={() => mutate('reject')} className={quietButton}>
          {t('reject')}
        </button>
      </div>
      {isError && <ActionError />}
    </div>
  );
}
