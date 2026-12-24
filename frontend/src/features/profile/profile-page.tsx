// The profile of the person who is logged in. Feature 003 will add the photo, the bio and editing.
import { Bookmark, Grid3x3, Repeat2, User } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { mainButton } from '../../shared/ui/button-style';
import { EmptyState } from '../../shared/ui/empty-state';
import { useMe } from '../auth/use-me';

const tabs = [
  { key: 'posts', icon: Grid3x3 },
  { key: 'reposts', icon: Repeat2 },
  { key: 'saved', icon: Bookmark },
] as const;

export function ProfilePage() {
  const { t } = useTranslation('pages');
  const me = useMe();
  const [openTab, setOpenTab] = useState<(typeof tabs)[number]>(tabs[0]);
  if (!me) return null;

  return (
    <>
      <header className="flex items-center gap-5 pb-8 md:gap-10">
        <div className="flex size-20 shrink-0 items-center justify-center rounded-full border border-border bg-surface md:size-36">
          <User aria-hidden className="size-10 text-muted md:size-16" strokeWidth={1.25} />
        </div>
        <div className="flex min-w-0 flex-col items-start gap-3">
          <h1 className="max-w-full text-xl break-words">{me.username}</h1>
          {/* Nobody can post or follow yet, so the numbers are really 0. Features 005 and 006 will count them. */}
          <ul className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
            <li><b>0</b> {t('profile.posts')}</li>
            <li><b>0</b> {t('profile.followers')}</li>
            <li><b>0</b> {t('profile.following')}</li>
          </ul>
          <p className="max-w-full text-sm font-semibold break-words">{me.fullName}</p>
          <button type="button" disabled className={mainButton}>{t('profile.edit')}</button>
        </div>
      </header>

      <div role="tablist" aria-label={t('profile.sections')} className="flex border-t border-border">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isOpen = tab === openTab;
          return (
            <button key={tab.key} type="button" role="tab" aria-selected={isOpen} aria-controls="profile-panel"
              onClick={() => setOpenTab(tab)}
              className={`-mt-px flex flex-1 cursor-pointer items-center justify-center gap-2 border-t py-3 text-xs font-semibold ${isOpen ? 'border-text' : 'border-transparent text-muted'}`}>
              <Icon aria-hidden className="size-4" />
              {t(`profile.tabs.${tab.key}`)}
            </button>
          );
        })}
      </div>
      <div id="profile-panel" role="tabpanel" aria-label={t(`profile.tabs.${openTab.key}`)}>
        <EmptyState icon={openTab.icon} heading="h2" title={t(`profile.empty.${openTab.key}`)} />
      </div>
    </>
  );
}
