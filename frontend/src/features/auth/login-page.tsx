'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useTranslation } from 'react-i18next';
import { api } from '../../shared/api/client';
import { Field, Form } from '../../shared/ui/form';
import { GuestPage } from './guest-page';
import { useEnter } from './use-me';

export function LoginPage() {
  const { t } = useTranslation('auth');
  const search = useSearchParams().toString(); // keeps ?next=... when the guest goes to registration
  const { mutate, error, isPending } = useEnter('/auth/login');
  // The server cannot send letters without its settings. Then there is no link.
  const { data: reset } = useQuery({ queryKey: ['password-reset'], queryFn: () => api<{ enabled: boolean }>('/auth/reset') });

  return (
    <GuestPage>
      <Form button={t('login.button')} isSending={isPending} error={error} onSend={(values) => mutate(values)}>
        <Field name="email" type="email" autoComplete="email" error={error} />
        <Field name="password" type="password" autoComplete="current-password" error={error} />
      </Form>
      {reset?.enabled && (
        <p className="mt-4 text-center text-sm">
          <Link href="/forgot-password" className="font-semibold text-accent hover:opacity-70">{t('forgot.link')}</Link>
        </p>
      )}
      <p className="mt-8 border-t border-border pt-6 text-center text-sm">
        {t('login.noAccount')}{' '}
        <Link href={search ? `/register?${search}` : '/register'} className="font-semibold text-accent hover:opacity-70">{t('login.toRegister')}</Link>
      </p>
    </GuestPage>
  );
}
