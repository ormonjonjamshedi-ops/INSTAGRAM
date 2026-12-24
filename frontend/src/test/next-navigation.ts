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
