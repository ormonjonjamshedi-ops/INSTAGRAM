// Two steps for a code from the email: the email itself and the code. For the registration and for the forgotten password.
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Field, Form } from '../../shared/ui/form';
import { useCheckCode, useCountdown, useSendCode, type CodePath } from './use-email-code';

type EmailStepProps = { path: CodePath; email: string; hint: string; onSent: (email: string, waitSec: number) => void };

export function EmailStep({ path, email, hint, onSent }: EmailStepProps) {
  const { t } = useTranslation('auth');
  const { mutate, error, isPending } = useSendCode(path);
  return (
    <Form button={t('register.sendCode')} isSending={isPending} error={error}
      onSend={(values) => mutate(values.email!, { onSuccess: (waitSec) => onSent(values.email!.trim(), waitSec) })}>
      <Hint>{hint}</Hint>
      <Field name="email" type="email" autoComplete="email" defaultValue={email} error={error} />
    </Form>
  );
}

type CodeStepProps = { path: CodePath; hint: string; email: string; waitSec: number; onBack: () => void; onDone: (code: string) => void };

export function CodeStep({ path, hint, email, waitSec, onBack, onDone }: CodeStepProps) {
  const { t } = useTranslation('auth');
  const check = useCheckCode(path);
  const again = useSendCode(path);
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
        <Hint>{hint}</Hint>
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

export const Hint = ({ children }: { children: ReactNode }) => <p className="text-center text-sm wrap-anywhere text-muted">{children}</p>;

export function LinkButton({ isDisabled = false, onClick, children }: { isDisabled?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" disabled={isDisabled} onClick={onClick}
      className="cursor-pointer text-sm font-semibold text-accent hover:opacity-70 disabled:cursor-default disabled:text-muted disabled:opacity-100">
      {children}
    </button>
  );
}

/** 65 -> 1:05 */
const asTime = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
