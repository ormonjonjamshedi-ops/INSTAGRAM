// The tests use this file instead of "next/navigation". The address lives in the test browser (window.location).
import { useMemo, useSyncExternalStore } from 'react';

const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener('popstate', listener); // the Back button
  return () => {
    listeners.delete(listener);
    window.removeEventListener('popstate', listener);
  };
}

function go(address: string, how: 'pushState' | 'replaceState') {
  window.history[how](null, '', address);
  listeners.forEach((listener) => listener());
}

const router = {
  push: (address: string) => go(address, 'pushState'),
  replace: (address: string) => go(address, 'replaceState'),
};

export function useRouter() {
  return router;
}

export function usePathname(): string {
  return useSyncExternalStore(subscribe, () => window.location.pathname, () => '/');
}

export function useSearchParams(): URLSearchParams {
  const search = useSyncExternalStore(subscribe, () => window.location.search, () => '');
  return useMemo(() => new URLSearchParams(search), [search]);
}

/** matchAddress('/u/[username]', '/u/anna') gives { username: 'anna' }. Another address gives null. */
export function matchAddress(address: string, pathname: string): Record<string, string> | null {
  const names = address.split('/');
  const parts = pathname.split('/');
  if (names.length !== parts.length) return null;
  const params: Record<string, string> = {};
  for (const [i, name] of names.entries()) {
    if (/^\[\w+\]$/.test(name) && parts[i]) params[name.slice(1, -1)] = parts[i];
    else if (name !== parts[i]) return null;
  }
  return params;
}

/** openSite() puts all addresses of the site here, for example "/u/[username]". */
export const knownAddresses: string[] = [];

export function useParams() {
  const pathname = usePathname();
  return knownAddresses.map((address) => matchAddress(address, pathname)).find((params) => params) ?? {};
}
