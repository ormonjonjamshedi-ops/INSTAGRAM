// The profile of a person I have blocked: only the photo, the names and "Unblock".
import { Ban } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Avatar } from '../../shared/ui/avatar';
import { EmptyState } from '../../shared/ui/empty-state';
import type { Profile } from '../profile/use-profile';
import { UnblockButton } from './unblock-button';

export function BlockedProfile({ profile }: { profile: Profile }) {
  const { t } = useTranslation('moderation');
  return (
    <>
      <header className="flex items-center gap-5 pb-8 md:gap-10">
        <Avatar url={profile.avatarUrl} className="size-20 md:size-36" />
        <div className="flex min-w-0 flex-col items-start gap-3">
          <h1 className="max-w-full text-xl break-words">{profile.username}</h1>
          <p className="max-w-full text-sm font-semibold break-words">{profile.fullName}</p>
          <UnblockButton person={profile} isMain />
        </div>
      </header>
      <EmptyState icon={Ban} heading="h2" title={t('block.blocked')}>
        <p className="text-sm text-muted">{t('block.blockedAbout')}</p>
      </EmptyState>
    </>
  );
}
