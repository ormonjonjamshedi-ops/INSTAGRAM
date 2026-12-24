// Opens the site in a test: finds the page of an address in src/app/, like Next.js does.
import { render } from '@testing-library/react';
import type { ComponentType } from 'react';
import SiteLayout from '../app/(site)/layout';
import WelcomeLayout from '../app/welcome/layout';
import { Providers } from '../shell/providers';
import { knownAddresses, matchAddress, usePathname } from './next-navigation';

const files = import.meta.glob<ComponentType>('../app/**/page.tsx', { eager: true, import: 'default' });

/** Example: ../app/(site)/reels/page.tsx has the address /reels. "(site)" is not a part of the address. */
const pages = Object.entries(files).map(([file, Page]) => ({
  address: file.replace('../app', '').replace('/(site)', '').replace('/page.tsx', '') || '/',
  hasMenu: file.includes('/(site)/'),
  Page,
}));

knownAddresses.push(...pages.map((page) => page.address));

export const addresses = pages.map((page) => page.address).filter((address) => !address.includes('['));

function OpenPage() {
  const pathname = usePathname();
  const found = pages.find((page) => matchAddress(page.address, pathname)) ?? pages.find((page) => page.address === '/[...rest]')!;
  const page = <found.Page />;
  if (found.address.startsWith('/welcome/')) return <WelcomeLayout>{page}</WelcomeLayout>;
  return found.hasMenu ? <SiteLayout>{page}</SiteLayout> : page;
}

export function openSite(path = '/') {
  window.history.replaceState(null, '', path);
  render(<Providers><OpenPage /></Providers>);
}

/** The address that is open now, with the part after "?". */
export const address = () => window.location.pathname + window.location.search;
