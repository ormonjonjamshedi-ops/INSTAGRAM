// The parts shared by the login, registration and password forms.
import { CircleAlert, Eye, EyeOff } from 'lucide-react';
import { useId, useState, type FormEvent, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { APP_NAME } from '../../app/brand';
import { ApiError } from '../../shared/api/client';
import { languages } from '../../shared/i18n';
import { ServerStatusBanner } from '../../shared/server-status/server-status-banner';

/** The whole page of a guest: the name, the form and the languages. */
export function GuestPage({ children }: { children: ReactNode }) {
  const { t, i18n } = useTranslation('shell');

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-6 px-4 py-8">
      <div className="w-full max-w-[350px]">
        <ServerStatusBanner />
        <h1 className="mb-8 text-center text-4xl font-bold tracking-tight">{APP_NAME}</h1>
        {children}
      </div>

      <div className="flex gap-4 text-xs text-muted">
        {languages.map((language) => (
          <button key={language} type="button" aria-pressed={language === i18n.language} onClick={() => void i18n.changeLanguage(language)}
            className={`cursor-pointer hover:underline ${language === i18n.language ? 'font-semibold text-text' : ''}`}>
            {t(`language.${language}`)}
          </button>
        ))}
      </div>
    </main>
  );
}

type FormProps = {
  button: string;
  isSending: boolean;
  error: Error | null;
  onSend: (values: Record<string, string>, form: HTMLFormElement) => void;
  children: ReactNode;
};

/** Collects the fields and sends them. The server checks them, so noValidate switches off the checks of the browser. */
export function Form({ button, isSending, error, onSend, children }: FormProps) {
  const { t, i18n } = useTranslation('auth');

  function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    onSend(Object.fromEntries(new FormData(form)) as Record<string, string>, form);
  }

  // Errors of fields are shown next to the fields. Here is only the common one.
  const hasFieldErrors = error instanceof ApiError && Object.keys(error.fields).length > 0;
  const code = error instanceof ApiError && i18n.exists(`auth:errors.${error.code}`) ? error.code : 'UNKNOWN';

  return (
    <form noValidate onSubmit={send} className="flex flex-col gap-3">
      {children}
      <button type="submit" disabled={isSending}
        className="mt-2 cursor-pointer rounded-lg bg-accent px-4 py-2.5 text-sm font-semibold text-on-accent transition-opacity hover:opacity-85 disabled:cursor-default disabled:opacity-50">
        {button}
      </button>
      {error && !hasFieldErrors && (
        <p role="alert" className="flex items-center justify-center gap-2 py-2 text-center text-sm">
          <CircleAlert aria-hidden className="size-5 shrink-0" />
          {t(`errors.${code}`)}
        </p>
      )}
    </form>
  );
}

type FieldProps = {
  name: string;
  error: Error | null; // the answer of the server for the whole form
  type?: 'text' | 'email' | 'tel' | 'password';
  autoComplete: string;
  placeholder?: string;
};

export function Field({ name, error, type = 'text', autoComplete, placeholder }: FieldProps) {
  const { t } = useTranslation('auth');
  const id = useId();
  const [isVisible, setIsVisible] = useState(false); // only for passwords
  const isPassword = type === 'password';
  const EyeIcon = isVisible ? Eye : EyeOff;
  const code = error instanceof ApiError ? error.fields[name] : undefined;

  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-xs font-semibold text-muted">
        {t(`fields.${name}`)}
      </label>
      <div className="relative">
        <input id={id} name={name} type={isPassword && isVisible ? 'text' : type} autoComplete={autoComplete} placeholder={placeholder} autoCapitalize="none"
          aria-invalid={code !== undefined} aria-describedby={code && `${id}-error`}
          className={`w-full rounded-lg border bg-surface px-3 py-2.5 text-base placeholder:text-muted ${isPassword ? 'pr-12 [&::-ms-reveal]:hidden' : ''} ${code ? 'border-text' : 'border-border'}`} />
        {isPassword && (
          <button type="button" aria-label={t(isVisible ? 'hidePassword' : 'showPassword')} onClick={() => setIsVisible(!isVisible)}
            className="absolute inset-y-0 right-0 flex w-12 cursor-pointer items-center justify-center rounded-lg text-muted hover:text-text">
            <EyeIcon aria-hidden className="size-5" />
          </button>
        )}
      </div>
      {code && (
        <p id={`${id}-error`} className="flex items-center gap-1.5 text-xs">
          <CircleAlert aria-hidden className="size-4 shrink-0" />
          {/* First the text for this field, then the common one. */}
          {t([`fieldErrors.${name}.${code}`, `fieldErrors.${code}`, 'errors.UNKNOWN'])}
        </p>
      )}
    </div>
  );
}
