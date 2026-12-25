'use client';

// /settings/account: the open or private account, the change of the password and the deletion of the account.
import { useMutation } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { api } from '../../shared/api/client';
import { Field, Form } from '../../shared/ui/form';
import { PrivacySwitch } from '../follow/privacy-switch';
import { DeleteAccount } from './delete-account';

export function AccountPage() {
  const { t } = useTranslation('auth');
  const { mutate, error, isPending, isSuccess } = useMutation({
    mutationFn: (body: object) => api('/auth/password', { method: 'POST', body }),
  });

  return (
    <section className="mx-auto max-w-[350px]">
      <h1 className="mb-6 text-xl font-bold">{t('settings')}</h1>
      <PrivacySwitch />
      <h2 className="mb-4 font-semibold">{t('password.title')}</h2>
      <Form button={t('password.button')} isSending={isPending} error={error}
        onSend={(values, form) => mutate(values, { onSuccess: () => form.reset() })}>
        <Field name="currentPassword" type="password" autoComplete="current-password" error={error} />
        <Field name="newPassword" type="password" autoComplete="new-password" error={error} />
      </Form>
      {isSuccess && <p role="status" className="mt-4 text-center text-sm font-semibold">{t('password.done')}</p>}
      <DeleteAccount />
    </section>
  );
}
