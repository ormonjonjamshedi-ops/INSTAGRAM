'use client';

// /forgot-password in three steps: the email, the code from the letter, the new password.
import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useTranslation } from 'react-i18next';
import { api } from '../../shared/api/client';
import { mainButton } from '../../shared/ui/button-style';
import { Field, Form } from '../../shared/ui/form';
import { CodeStep, EmailStep, LinkButton } from './code-steps';
import { GuestPage } from './guest-page';

const PATH = '/auth/reset';
type Step = { name: 'email' } | { name: 'code'; waitSec: number } | { name: 'password'; code: string } | { name: 'done' };

export function ForgotPasswordPage() {
  const { t } = useTranslation('auth');
  const [email, setEmail] = useState('');
  const [step, setStep] = useState<Step>({ name: 'email' });
  const goBack = () => setStep({ name: 'email' });

  return (
    <GuestPage>
      <h2 className="mb-3 text-center text-lg font-semibold">
        {t(step.name === 'password' || step.name === 'done' ? 'reset.title' : 'forgot.title')}
      </h2>
      {step.name === 'email' && (
        <EmailStep path={PATH} email={email} hint={t('forgot.text')} onSent={(typed, waitSec) => {
          setEmail(typed);
          setStep({ name: 'code', waitSec });
        }} />
      )}
      {step.name === 'code' && (
        <CodeStep path={PATH} email={email} hint={t('forgot.sent', { email })} waitSec={step.waitSec} onBack={goBack}
          onDone={(code) => setStep({ name: 'password', code })} />
      )}
      {step.name === 'password' && (
        <PasswordStep email={email} code={step.code} onBack={goBack} onDone={() => setStep({ name: 'done' })} />
      )}
      {step.name === 'done' ? (
        <div className="flex flex-col items-center gap-5 text-center text-sm">
          <p role="status">{t('reset.done')}</p>
          <Link href="/login" className={mainButton}>{t('toLogin')}</Link>
        </div>
      ) : (
        <p className="mt-8 border-t border-border pt-6 text-center text-sm">
          <Link href="/login" className="font-semibold text-accent hover:opacity-70">{t('toLogin')}</Link>
        </p>
      )}
    </GuestPage>
  );
}

type PasswordStepProps = { email: string; code: string; onBack: () => void; onDone: () => void };

function PasswordStep({ email, code, onBack, onDone }: PasswordStepProps) {
  const { t } = useTranslation('auth');
  const client = useQueryClient();
  const { mutate, error, isPending } = useMutation({
    mutationFn: ({ newPassword }: Record<string, string>) =>
      api(`${PATH}/password`, { method: 'POST', body: { email, code, newPassword } }),
    onSuccess: () => {
      // The server has ended all sessions of this account, maybe also the one of this browser.
      void client.invalidateQueries({ queryKey: ['me'] });
      onDone();
    },
  });
  return (
    <>
      <Form button={t('reset.button')} isSending={isPending} error={error} onSend={(values) => mutate(values)}>
        <Field name="newPassword" type="password" autoComplete="new-password" autoFocus error={error} />
      </Form>
      <div className="mt-4 flex justify-center">
        <LinkButton onClick={onBack}>{t('register.otherEmail')}</LinkButton>
      </div>
    </>
  );
}
