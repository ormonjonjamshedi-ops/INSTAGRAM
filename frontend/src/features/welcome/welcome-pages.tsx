'use client';

// The two steps after the registration: a photo, then friends. Both can be skipped.
// The page the guest wanted goes with them in the address: ?next=/p/1
import { useQueryClient } from '@tanstack/react-query';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { mainButton } from '../../shared/ui/button-style';
import { GuestPage } from '../auth/guest-page';
import { safeNext, withNext } from '../auth/next-path';
import { forgetRegistration, useMe } from '../auth/use-me';
import { PhotoPicker, useSavePhoto } from '../profile/photo-picker';
import { profilePath } from '../profile/use-profile';

export function WelcomePhotoPage() {
  const { t } = useTranslation('welcome');
  const me = useMe();
  const next = useSearchParams().get('next');
  const client = useQueryClient();
  const photo = useSavePhoto();
  useEffect(() => forgetRegistration(client), [client]); // the steps are open, the registration is over
  if (!me) return null;

  return (
    <Step title={t('photo')} button={me.avatarUrl ? t('next') : t('skip')} address={withNext('/welcome/friends', next)} isWaiting={photo.isPending}>
      <PhotoPicker me={me} photo={photo} />
    </Step>
  );
}

export function WelcomeFriendsPage() {
  const { t } = useTranslation('welcome');
  const me = useMe();
  const next = useSearchParams().get('next');
  if (!me) return null;

  return (
    <Step title={t('friends')} button={t('next')} address={safeNext(next, profilePath(me.username))}>
      {/* Feature 006 shows the people here. */}
      <p className="py-8 text-center text-muted">{t('nobody')}</p>
    </Step>
  );
}

type StepProps = { title: string; button: string; address: string; isWaiting?: boolean; children: ReactNode };

function Step({ title, button, address, isWaiting = false, children }: StepProps) {
  const router = useRouter();
  return (
    <GuestPage>
      <h2 className="mb-6 text-center text-xl font-bold">{title}</h2>
      {children}
      <button type="button" disabled={isWaiting} onClick={() => router.push(address)} className={`w-full ${mainButton}`}>{button}</button>
    </GuestPage>
  );
}
