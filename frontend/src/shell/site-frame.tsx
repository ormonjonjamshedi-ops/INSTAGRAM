'use client';

// The frame of every page: menu on the left, page in the middle, suggestions on the right.
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { ServerStatusBanner } from '../shared/server-status/server-status-banner';
import { MessagesButton } from './messages-button';
import { SideMenu } from './side-menu';
import { Suggestions } from './suggestions';

export function SiteFrame({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  // Reels take the whole place beside the menu (015-AC23).
  const isReels = /^\/reels(\/|$)/.test(pathname.toLowerCase());
  if (isReels) {
    return (
      <div className="min-h-dvh md:flex">
        <SideMenu />
        <main className="min-w-0 flex-1">
          <div className="relative z-30 px-4 empty:hidden md:absolute md:inset-x-18 md:top-4"><ServerStatusBanner /></div>
          {children}
        </main>
      </div>
    );
  }

  // Messages need the whole width: a list and a chat side by side. The form of a post has the picture and the text side by side.
  const isForm = /^\/(create(\/reel)?|p\/[^/]+\/edit)$/.test(pathname);
  const isWide = isForm || pathname.startsWith('/messages');
  return (
    <div className="min-h-dvh md:flex">
      <SideMenu />

      <div className="flex min-w-0 flex-1 justify-center gap-16 px-4 pt-4 pb-20 md:pt-8 md:pb-8">
        <main className={`w-full min-w-0 ${isForm ? 'max-w-[900px]' : isWide ? 'max-w-[1100px]' : 'max-w-[630px]'}`}>
          <ServerStatusBanner />
          {children}
        </main>
        {!isWide && <Suggestions />}
      </div>
      <MessagesButton />
    </div>
  );
}
