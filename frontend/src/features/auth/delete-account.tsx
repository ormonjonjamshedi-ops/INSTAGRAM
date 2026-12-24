// The end of /settings/account: delete the account after a warning and the password.
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Field, Form } from '../../shared/ui/form';
import { useDeleteAccount } from './use-me';

export function DeleteAccount() {
  const { t } = useTranslation('auth');
  const [isOpen, setIsOpen] = useState(false);
  const { mutate, error, isPending, reset } = useDeleteAccount();

  function close() {
    reset(); // forget the old error
    setIsOpen(false);
  }

  return (
    <section className="mt-12 border-t border-border pt-6">
      {!isOpen && (
        <button type="button" onClick={() => setIsOpen(true)} className="cursor-pointer text-sm font-semibold hover:opacity-70">{t('deleting.open')}</button>
      )}
      {isOpen && (
        <>
          <h2 className="mb-3 text-xl font-bold">{t('deleting.open')}</h2>
          <p className="mb-4 text-sm">{t('deleting.warning')}</p>
          <Form button={t('deleting.button')} isSending={isPending} error={error} onSend={(values) => mutate(values)}>
            <Field name="password" type="password" autoComplete="current-password" error={error} />
          </Form>
          <button type="button" disabled={isPending} onClick={close} className="mt-4 w-full cursor-pointer text-sm font-semibold hover:opacity-70 disabled:opacity-50">{t('deleting.cancel')}</button>
        </>
      )}
    </section>
  );
}
