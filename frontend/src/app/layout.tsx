// The root of the site: the HTML around every page.
//
// How to add a page: src/app/(site)/<address>/page.tsx with one line, for example
//   export { ArchivePage as default } from '../../../features/archive/archive-page';
// The page itself is in src/features/ and starts with 'use client'.
import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { APP_NAME } from '../shell/brand';
import { Providers } from '../shell/providers';
import '../styles/theme.css';

export const metadata: Metadata = {
  title: APP_NAME,
  icons: { icon: { url: '/favicon.svg', type: 'image/svg+xml' }, apple: '/apple-touch-icon.png' },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="tg">
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
