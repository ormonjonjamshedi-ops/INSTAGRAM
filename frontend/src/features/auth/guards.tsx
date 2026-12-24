// The guards decide who may see a page.
import type { ReactNode } from 'react';
import { Navigate, useLocation, useSearchParams } from 'react-router';
import { APP_NAME } from '../../app/brand';
import { ServerStatusBanner } from '../../shared/server-status/server-status-banner';
import { safeNext } from './next-path';
import { useMe } from './use-me';

type GuardProps = { children: ReactNode };

/** For all pages of the site. A guest goes to the login page. */
export function RequireUser({ children }: GuardProps) {
  const me = useMe();
  const { pathname, search, hash } = useLocation();

  if (me === undefined) {
    return (
      <main className="flex min-h-dvh flex-col items-center justify-center gap-6 p-4">
        <p className="text-3xl font-bold tracking-tight">{APP_NAME}</p>
        <ServerStatusBanner />
      </main>
    );
  }

  if (me === null) {
    const wanted = pathname + search + hash;
    return <Navigate to={wanted === '/' ? '/login' : `/login?next=${encodeURIComponent(wanted)}`} replace />;
  }

  return children;
}

/** For login and registration. After entering, the wanted page opens. */
export function GuestOnly({ children }: GuardProps) {
  const me = useMe();
  const [params] = useSearchParams();
  return me ? <Navigate to={safeNext(params.get('next'))} replace /> : children;
}
