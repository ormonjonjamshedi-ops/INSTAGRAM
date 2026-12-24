'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useTranslation } from 'react-i18next';
import { Field, Form } from '../../shared/ui/form';
import { GuestPage } from './guest-page';
import { useEnter } from './use-me';

export function RegisterPage() {
  const { t } = useTranslation('auth');
  const search = useSearchParams().toString(); // keeps ?next=... when the guest goes to login
  const { mutate, error, isPending } = useEnter('/auth/register');

  return (
    <GuestPage>
      <Form button={t('register.button')} isSending={isPending} error={error} onSend={(values) => mutate(values)}>
        <Field name="fullName" autoComplete="name" error={error} />
        <Field name="username" autoComplete="username" error={error} />
        <Field name="phone" type="tel" autoComplete="tel" placeholder="+992901234567" error={error} />
        <Field name="email" type="email" autoComplete="email" error={error} />
        <Field name="password" type="password" autoComplete="new-password" error={error} />
      </Form>
      <p className="mt-8 border-t border-border pt-6 text-center text-sm">
        {t('register.hasAccount')}{' '}
        <Link href={search ? `/login?${search}` : '/login'} className="font-semibold text-accent hover:opacity-70">{t('register.toLogin')}</Link>
      </p>
    </GuestPage>
  );
}
