'use client';

// The guards decide who may see a page.
import { useQueryClient } from '@tanstack/react-query';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, type ReactNode } from 'react';
import { ServerStatusBanner } from '../../shared/server-status/server-status-banner';
import { WaitingScreen } from '../../shell/waiting-screen';
import { safeNext } from './next-path';
import { forgetLogout, hasLoggedOut, useMe } from './use-me';

type GuardProps = { children: ReactNode };

/** For all pages of the site. A guest goes to the login page. */
export function RequireUser({ children }: GuardProps) {
  const me = useMe();
  const client = useQueryClient();
  const pathname = usePathname();

  if (me === undefined) return <WaitingScreen><ServerStatusBanner /></WaitingScreen>;

  if (me === null) {
    // The login page opens the wanted page later. Whoever pressed "Log out" does not need it.
    const wanted = pathname + window.location.search + window.location.hash;
    const isSimple = wanted === '/' || hasLoggedOut(client);
    return <GoTo address={isSimple ? '/login' : `/login?next=${encodeURIComponent(wanted)}`} />;
  }

  return children;
}

/** For login and registration. After entering, the wanted page opens. */
export function GuestOnly({ children }: GuardProps) {
  const me = useMe();
  const client = useQueryClient();
  const next = useSearchParams().get('next');
  useEffect(() => forgetLogout(client), [client]); // the login page is open, the logout is over

  return me ? <GoTo address={safeNext(next)} /> : children;
}

/** Opens another address instead of this one. The logo stays until the new page comes. */
function GoTo({ address }: { address: string }) {
  const router = useRouter();
  useEffect(() => router.replace(address), [router, address]);
  return <WaitingScreen />;
}
