// All pages of this folder have the menu and need a logged-in user.
// "(site)" is only a group: it is not a part of the address.
import type { ReactNode } from 'react';
import { RequireUser } from '../../features/auth/guards';
import { CallCenter } from '../../features/calls/call-center';
import { LiveConnection } from '../../features/messages/live';
import { SiteFrame } from '../../shell/site-frame';

export default function SiteLayout({ children }: { children: ReactNode }) {
  return (
    <RequireUser>
      <LiveConnection />
      <CallCenter>
        <SiteFrame>{children}</SiteFrame>
      </CallCenter>
    </RequireUser>
  );
}
