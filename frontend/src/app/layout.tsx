// The frame of every page: menu on the left, page in the middle, suggestions on the right.
import { Outlet } from 'react-router';
import { ServerStatusBanner } from '../shared/server-status/server-status-banner';
import { MessagesButton } from './messages-button';
import { SideMenu } from './side-menu';
import { Suggestions } from './suggestions';

export function Layout() {
  return (
    <div className="min-h-dvh md:flex">
      <SideMenu />

      <div className="flex min-w-0 flex-1 justify-center gap-16 px-4 pt-4 pb-20 md:pt-8 md:pb-8">
        <main className="w-full max-w-[630px] min-w-0">
          <ServerStatusBanner />
          {/* Outlet is the place where the open page appears. */}
          <Outlet />
        </main>
        <Suggestions />
      </div>
      <MessagesButton />
    </div>
  );
}
