'use client';

// /u/<username>: the profile of any person. My own one also has "Edit profile" and the saved posts.
import { Bookmark, CircleAlert, Clapperboard, Grid3x3, Heart, LoaderCircle, Lock, Repeat2, Store } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ApiError } from '../../shared/api/client';
import { mainButton, quietButton } from '../../shared/ui/button-style';
import { EmptyState } from '../../shared/ui/empty-state';
import { BlockedProfile } from '../blocks/blocked-profile';
import { FollowButton } from '../follow/follow-button';
import { PrivateAccount } from '../follow/private-account';
import { PostGrid, ReelGrid } from '../post/post-grid';
import { LikedReels } from '../reels/liked-reels';
import { RepostedPosts } from '../reposts/reposted-posts';
import { ProductGrid } from '../shop/product-grid';
import { MessageButton } from '../messages/message-button';
import { ProfilePhoto } from '../stories/profile-photo';
import { SavedPosts } from '../saves/saved-posts';
import { NotFoundPage } from '../../shell/not-found-page';
import { ProfileMenu } from './profile-menu';
import { profilePath, useProfile, type Profile } from './use-profile';

export function ProfilePage() {
  const { t } = useTranslation('profile');
  const { username } = useParams<{ username: string }>();
  const { data: profile, error, isFetching, refetch } = useProfile(username);

  if (error instanceof ApiError && error.status === 404) return <NotFoundPage />;
  if (profile?.isBlocked) return <BlockedProfile profile={profile} />;
  if (profile) return <ProfileView key={profile.id} profile={profile} />;
  if (isFetching) {
    return (
      <p role="status" className="flex items-center justify-center gap-3 py-20 text-muted">
        <LoaderCircle aria-hidden className="size-6 animate-spin" />
        {t('loading')}
      </p>
    );
  }
  return (
    <EmptyState icon={CircleAlert} title={t('failed')}>
      <button type="button" className={mainButton} onClick={() => void refetch()}>{t('retry')}</button>
    </EmptyState>
  );
}

function ProfileView({ profile }: { profile: Profile }) {
  const { t } = useTranslation('profile');
  const { counts } = profile;
  return (
    <>
      <header className="flex items-center gap-5 pb-8 md:gap-10">
        <ProfilePhoto profile={profile} />
        <div className="flex min-w-0 flex-col items-start gap-3">
          <div className="flex max-w-full items-center gap-2">
            <h1 className="min-w-0 text-xl break-words">{profile.username}</h1>
            {profile.isMe && profile.isPrivate && <Lock role="img" aria-label={t('follow:privacy.title')} className="size-4 shrink-0" />}
          </div>
          <ul className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
            <li><b>{counts.posts}</b> {t('posts')}</li>
            {(['followers', 'following'] as const).map((side) => {
              const text = <><b>{counts[side]}</b> {t(side)}</>;
              // Чужой видит числа закрытого аккаунта, но сами списки ему не открываются.
              if (!profile.canViewContent) return <li key={side}>{text}</li>;
              return <li key={side}><Link href={`${profilePath(profile.username)}/${side}`} className="hover:opacity-70">{text}</Link></li>;
            })}
          </ul>
          <div className="max-w-full text-sm">
            <p className="font-semibold break-words">{profile.fullName}</p>
            {profile.bio && <p className="break-words whitespace-pre-line">{profile.bio}</p>}
            {profile.phone && <a href={`tel:${profile.phone}`} className="text-accent hover:opacity-70">{profile.phone}</a>}
          </div>
          {profile.isMe && (
            <div className="flex flex-wrap gap-2">
              <Link href="/settings/profile" className={mainButton}>{t('edit')}</Link>
              <Link href="/stories/archive" className={quietButton}>{t('stories:archive.link')}</Link>
            </div>
          )}
          {!profile.isMe && (
            <div className="flex flex-wrap gap-2">
              <FollowButton person={profile} />
              <MessageButton personId={profile.id} />
              <ProfileMenu person={profile} />
            </div>
          )}
        </div>
      </header>
      {profile.canViewContent ? <ProfileTabs username={profile.username} isMe={profile.isMe} isSeller={profile.isSeller ?? false} /> : <PrivateAccount />}
    </>
  );
}

const allTabs = [
  { key: 'posts', icon: Grid3x3 },
  { key: 'reels', icon: Clapperboard },
  { key: 'shop', icon: Store },
  { key: 'reposts', icon: Repeat2 },
  { key: 'saved', icon: Bookmark },
  { key: 'liked', icon: Heart },
] as const;

function ProfileTabs({ username, isMe, isSeller }: { username: string; isMe: boolean; isSeller: boolean }) {
  const { t } = useTranslation('profile');
  const isShown = { posts: true, reels: true, shop: isSeller, reposts: true, saved: isMe, liked: isMe }; // only I see what I have saved and liked
  const tabs = allTabs.filter((tab) => isShown[tab.key]);
  const [openTab, setOpenTab] = useState<(typeof allTabs)[number]>(allTabs[0]);

  return (
    <>
      <div role="tablist" aria-label={t('sections')} className="flex border-t border-border">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isOpen = tab === openTab;
          return (
            <button key={tab.key} type="button" role="tab" aria-selected={isOpen} aria-controls="profile-panel"
              onClick={() => setOpenTab(tab)}
              className={`-mt-px flex flex-1 cursor-pointer items-center justify-center gap-2 border-t py-3 text-xs font-semibold ${isOpen ? 'border-text' : 'border-transparent text-muted'}`}>
              <Icon aria-hidden className="size-5 md:size-4" />
              {/* So many names have no place on a phone. */}
              <span className="sr-only md:not-sr-only">{t(`tabs.${tab.key}`)}</span>
            </button>
          );
        })}
      </div>
      <div id="profile-panel" role="tabpanel" aria-label={t(`tabs.${openTab.key}`)}>
        {openTab.key === 'posts' && <PostGrid username={username} />}
        {openTab.key === 'reels' && <ReelGrid username={username} />}
        {openTab.key === 'shop' && <ProductGrid username={username} isMe={isMe} />}
        {openTab.key === 'reposts' && <RepostedPosts username={username} />}
        {openTab.key === 'saved' && <SavedPosts />}
        {openTab.key === 'liked' && <LikedReels />}
      </div>
    </>
  );
}
