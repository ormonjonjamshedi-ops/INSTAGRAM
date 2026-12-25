'use client';

// /forgot-password: asks for the email and sends a letter with a link.
import { useMutation } from '@tanstack/react-query';
import Link from 'next/link';
import { useTranslation } from 'react-i18next';
import { api } from '../../shared/api/client';
import { mainButton } from '../../shared/ui/button-style';
import { Field, Form } from '../../shared/ui/form';
import { GuestPage } from './guest-page';

export function ForgotPasswordPage() {
  const { t, i18n } = useTranslation('auth');
  const { mutate, error, isPending, isSuccess } = useMutation({
    mutationFn: ({ email }: Record<string, string>) =>
      api('/auth/reset', { method: 'POST', body: { email, language: i18n.language } }),
  });

  return (
    <GuestPage>
      <h2 className="mb-2 text-center text-lg font-semibold">{t('forgot.title')}</h2>
      {isSuccess ? (
        <div className="flex flex-col items-center gap-5 text-center text-sm">
          <p role="status">{t('forgot.sent')}</p>
          <Link href="/login" className={mainButton}>{t('toLogin')}</Link>
        </div>
      ) : (
        <>
          <p className="mb-5 text-center text-sm text-muted">{t('forgot.text')}</p>
          <Form button={t('forgot.button')} isSending={isPending} error={error} onSend={(values) => mutate(values)}>
            <Field name="email" type="email" autoComplete="email" error={error} />
          </Form>
          <p className="mt-8 border-t border-border pt-6 text-center text-sm">
            <Link href="/login" className="font-semibold text-accent hover:opacity-70">{t('toLogin')}</Link>
          </p>
        </>
      )}
    </GuestPage>
  );
}
