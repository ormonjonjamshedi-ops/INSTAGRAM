import { useTranslation } from 'react-i18next';
import { Link, useLocation } from 'react-router';
import { Field, Form, GuestPage } from './auth-form';
import { useEnter } from './use-me';

export function LoginPage() {
  const { t } = useTranslation('auth');
  const { search } = useLocation(); // keeps ?next=... when the guest goes to registration
  const { mutate, error, isPending } = useEnter('/auth/login');

  return (
    <GuestPage>
      <Form button={t('login.button')} isSending={isPending} error={error} onSend={(values) => mutate(values)}>
        <Field name="email" type="email" autoComplete="email" error={error} />
        <Field name="password" type="password" autoComplete="current-password" error={error} />
      </Form>
      <p className="mt-8 border-t border-border pt-6 text-center text-sm">
        {t('login.noAccount')}{' '}
        <Link to={`/register${search}`} className="font-semibold text-accent hover:opacity-70">{t('login.toRegister')}</Link>
      </p>
    </GuestPage>
  );
}
