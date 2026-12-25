'use client';

// /reset-password#<token>: the link from the letter opens this page. Here the person sets a new password.
import { useMutation, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useTranslation } from 'react-i18next';
import { api, ApiError } from '../../shared/api/client';
import { mainButton } from '../../shared/ui/button-style';
import { Field, Form } from '../../shared/ui/form';
import { GuestPage } from './guest-page';

export function ResetPasswordPage() {
  const { t } = useTranslation('auth');
  const client = useQueryClient();
  const { mutate, error, isPending, isSuccess } = useMutation({
    mutationFn: ({ newPassword }: Record<string, string>) =>
      api('/auth/reset/password', { method: 'POST', body: { token: window.location.hash.slice(1), newPassword } }),
    // The server has ended all sessions of this account, maybe also the one of this browser.
    onSuccess: () => client.invalidateQueries({ queryKey: ['me'] }),
  });
  const isOldLink = error instanceof ApiError && error.code === 'RESET_LINK_INVALID';

  return (
    <GuestPage>
      <h2 className="mb-5 text-center text-lg font-semibold">{t('reset.title')}</h2>
      {isSuccess ? (
        <div className="flex flex-col items-center gap-5 text-center text-sm">
          <p role="status">{t('reset.done')}</p>
          <Link href="/login" className={mainButton}>{t('toLogin')}</Link>
        </div>
      ) : (
        <Form button={t('reset.button')} isSending={isPending} error={error} onSend={(values) => mutate(values)}>
          <Field name="newPassword" type="password" autoComplete="new-password" error={error} />
        </Form>
      )}
      {isOldLink && (
        <p className="mt-4 text-center text-sm">
          <Link href="/forgot-password" className="font-semibold text-accent hover:opacity-70">{t('reset.again')}</Link>
        </p>
      )}
    </GuestPage>
  );
}
