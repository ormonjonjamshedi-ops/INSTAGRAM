'use client';

// /settings/profile: my name, bio, birthday, phone and photo.
import { useMutation } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { api, ApiError } from '../../shared/api/client';
import { Field, Form } from '../../shared/ui/form';
import { useMe, useShowMe, type Me } from '../auth/use-me';
import { PrivacySwitch } from '../follow/privacy-switch';
import { SellerSwitch } from '../shop/seller-switch';
import { PhotoPicker, useSavePhoto } from './photo-picker';
import { profilePath } from './use-profile';

type Values = Record<string, string>;

export function EditProfilePage() {
  const { t } = useTranslation('profile');
  const router = useRouter();
  const me = useMe();
  const showMe = useShowMe();
  const photo = useSavePhoto();
  const { mutate, error, isPending } = useMutation({
    mutationFn: save,
    onSuccess: ({ user }) => showMe(user),
  });
  if (!me) return null;

  function send(values: Values, form: HTMLFormElement) {
    // This runs only while the page is open: whoever has left it is not called back.
    mutate({ values, form }, { onSuccess: ({ user }) => router.push(profilePath(user.username)) });
  }

  return (
    <section className="mx-auto max-w-[350px]">
      <h1 className="mb-6 text-xl font-bold">{t('edit')}</h1>
      <PhotoPicker me={me} photo={photo} isLocked={isPending} />
      <PrivacySwitch /> {/* outside the form: it is saved at once */}
      <SellerSwitch />
      <Form button={t('save')} isSending={isPending || photo.isPending} error={error} onSend={send}>
        <Field name="fullName" autoComplete="name" defaultValue={me.fullName} error={error} />
        <Field name="username" autoComplete="username" defaultValue={me.username} error={error} />
        <Field name="bio" isLong defaultValue={me.bio} error={error} />
        <Field name="birthDate" type="date" autoComplete="bday" defaultValue={me.birthDate ?? ''} error={error} />
        <Field name="phone" type="tel" autoComplete="tel" defaultValue={me.phone} error={error} />
        <PhoneSwitch isOn={me.phoneVisible} />
        <Field name="email" type="email" defaultValue={me.email} isReadOnly error={error} />
      </Form>
      <Link href="/settings/account" className="mt-8 block text-center text-sm font-semibold text-accent hover:opacity-70">{t('account')}</Link>
    </section>
  );
}

function save({ values, form }: { values: Values; form: HTMLFormElement }) {
  // A half-written date looks empty. Without this check we would remove the birthday.
  const date = form.elements.namedItem('birthDate') as HTMLInputElement;
  if (date.validity.badInput) throw new ApiError(400, 'VALIDATION_ERROR', { birthDate: 'INVALID' });

  const body = { ...values, birthDate: values.birthDate || null, phoneVisible: values.phoneVisible === 'on' };
  return api<{ user: Me }>('/me', { method: 'PATCH', body });
}

/** A checkbox that looks like the switch of a phone. */
function PhoneSwitch({ isOn }: { isOn: boolean }) {
  const { t } = useTranslation('form');
  const id = useId();
  return (
    <div className="flex items-center justify-between gap-4 py-2 text-sm">
      <label htmlFor={id} className="cursor-pointer">{t('fields.phoneVisible')}</label>
      <input id={id} name="phoneVisible" type="checkbox" role="switch" defaultChecked={isOn}
        className="relative h-6 w-11 shrink-0 cursor-pointer appearance-none rounded-full bg-muted transition-colors before:absolute before:top-0.5 before:left-0.5 before:size-5 before:rounded-full before:bg-on-accent before:transition-transform checked:bg-accent checked:before:translate-x-5" />
    </div>
  );
}
