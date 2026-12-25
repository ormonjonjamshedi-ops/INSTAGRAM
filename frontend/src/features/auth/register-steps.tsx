// The registration in three steps: the email, the code from the letter, the rest of the data.
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Field, Form } from '../../shared/ui/form';
import { CodeStep, EmailStep, Hint, LinkButton } from './code-steps';
import { useEnter } from './use-me';

type Step = { name: 'email' } | { name: 'code'; waitSec: number } | { name: 'person'; code: string };

const PATH = '/auth/email-code';

export function RegisterSteps() {
  const { t } = useTranslation('auth');
  const [email, setEmail] = useState('');
  const [step, setStep] = useState<Step>({ name: 'email' });
  const goBack = () => setStep({ name: 'email' });

  if (step.name === 'code') {
    return (
      <CodeStep path={PATH} email={email} hint={t('register.codeHint', { email })} waitSec={step.waitSec} onBack={goBack}
        onDone={(code) => setStep({ name: 'person', code })} />
    );
  }
  if (step.name === 'person') return <PersonStep email={email} code={step.code} onBack={goBack} />;
  return (
    <EmailStep path={PATH} email={email} hint={t('register.emailHint')} onSent={(typed, waitSec) => {
      setEmail(typed);
      setStep({ name: 'code', waitSec });
    }} />
  );
}

function PersonStep({ email, code, onBack }: { email: string; code: string; onBack: () => void }) {
  const { t } = useTranslation('auth');
  const { mutate, error, isPending } = useEnter('/auth/register');
  return (
    <>
      <Form button={t('register.button')} isSending={isPending} error={error} onSend={(values) => mutate({ ...values, email, code })}>
        <Hint>{t('register.personHint')}</Hint>
        <Field name="email" type="email" autoComplete="email" defaultValue={email} isReadOnly error={error} />
        <Field name="fullName" autoComplete="name" autoFocus error={error} />
        <Field name="username" autoComplete="username" error={error} />
        <Field name="phone" type="tel" autoComplete="tel" placeholder="+992901234567" error={error} />
        <Field name="password" type="password" autoComplete="new-password" error={error} />
      </Form>
      <div className="mt-4 flex justify-center">
        <LinkButton onClick={onBack}>{t('register.otherEmail')}</LinkButton>
      </div>
    </>
  );
}
