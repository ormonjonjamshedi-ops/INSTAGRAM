'use client';

// The frame of every page: menu on the left, page in the middle, suggestions on the right.
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { ServerStatusBanner } from '../shared/server-status/server-status-banner';
import { MessagesButton } from './messages-button';
import { SideMenu } from './side-menu';
import { Suggestions } from './suggestions';

export function SiteFrame({ children }: { children: ReactNode }) {
  // Messages need the whole width: a list and a chat side by side.
  const isWide = usePathname().startsWith('/messages');
  return (
    <div className="min-h-dvh md:flex">
      <SideMenu />

      <div className="flex min-w-0 flex-1 justify-center gap-16 px-4 pt-4 pb-20 md:pt-8 md:pb-8">
        <main className={`w-full min-w-0 ${isWide ? 'max-w-[1100px]' : 'max-w-[630px]'}`}>
          <ServerStatusBanner />
          {children}
        </main>
        {!isWide && <Suggestions />}
      </div>
      <MessagesButton />
    </div>
  );
}
