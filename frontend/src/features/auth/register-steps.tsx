// The registration in three steps: the email, the code from the letter, the rest of the data.
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Field, Form } from '../../shared/ui/form';
import { useCheckCode, useCountdown, useSendCode } from './use-email-code';
import { useEnter } from './use-me';

type Step = { name: 'email' } | { name: 'code'; waitSec: number } | { name: 'person'; code: string };

export function RegisterSteps() {
  const [email, setEmail] = useState('');
  const [step, setStep] = useState<Step>({ name: 'email' });
  const goBack = () => setStep({ name: 'email' });

  if (step.name === 'code') {
    return <CodeStep email={email} waitSec={step.waitSec} onBack={goBack} onDone={(code) => setStep({ name: 'person', code })} />;
  }
  if (step.name === 'person') return <PersonStep email={email} code={step.code} onBack={goBack} />;
  return (
    <EmailStep email={email} onSent={(typed, waitSec) => {
      setEmail(typed);
      setStep({ name: 'code', waitSec });
    }} />
  );
}

function EmailStep({ email, onSent }: { email: string; onSent: (email: string, waitSec: number) => void }) {
  const { t } = useTranslation('auth');
  const { mutate, error, isPending } = useSendCode();
  return (
    <Form button={t('register.sendCode')} isSending={isPending} error={error}
      onSend={(values) => mutate(values.email!, { onSuccess: (waitSec) => onSent(values.email!.trim(), waitSec) })}>
      <Hint>{t('register.emailHint')}</Hint>
      <Field name="email" type="email" autoComplete="email" defaultValue={email} error={error} />
    </Form>
  );
}

type CodeStepProps = { email: string; waitSec: number; onBack: () => void; onDone: (code: string) => void };

function CodeStep({ email, waitSec, onBack, onDone }: CodeStepProps) {
  const { t } = useTranslation('auth');
  const check = useCheckCode();
  const again = useSendCode();
  const [left, startCount] = useCountdown(waitSec);
  const error = check.error ?? again.error;

  function sendAgain() {
    check.reset(); // the message about the old code
    again.mutate(email, { onSuccess: startCount });
  }

  return (
    <>
      <Form button={t('register.checkCode')} isSending={check.isPending} error={error}
        onSend={({ code = '' }) => {
          again.reset();
          check.mutate({ email, code }, { onSuccess: () => onDone(code) });
        }}>
        <Hint>{t('register.codeHint', { email })}</Hint>
        <Field name="code" autoComplete="one-time-code" inputMode="numeric" autoFocus error={error} />
      </Form>
      <div className="mt-4 flex flex-col items-center gap-3">
        <LinkButton isDisabled={left > 0 || again.isPending} onClick={sendAgain}>
          {left > 0 ? t('register.againIn', { time: asTime(left) }) : t('register.again')}
        </LinkButton>
        <LinkButton onClick={onBack}>{t('register.otherEmail')}</LinkButton>
      </div>
    </>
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

const Hint = ({ children }: { children: ReactNode }) => <p className="text-center text-sm wrap-anywhere text-muted">{children}</p>;

function LinkButton({ isDisabled = false, onClick, children }: { isDisabled?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" disabled={isDisabled} onClick={onClick}
      className="cursor-pointer text-sm font-semibold text-accent hover:opacity-70 disabled:cursor-default disabled:text-muted disabled:opacity-100">
      {children}
    </button>
  );
}

/** 65 -> 1:05 */
const asTime = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
