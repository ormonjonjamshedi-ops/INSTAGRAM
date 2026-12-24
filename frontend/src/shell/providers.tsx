'use client';

// Turns on the theme, the translations and the data for all pages.
import { QueryClientProvider } from '@tanstack/react-query';
import { useState, useSyncExternalStore, type ReactNode } from 'react';
import { I18nextProvider } from 'react-i18next';
import { createQueryClient } from '../shared/api/query-client';
import { createI18n } from '../shared/i18n';
import { initTheme } from '../shared/theme/theme';
import { WaitingScreen } from './waiting-screen';

type Props = { children: ReactNode };

/**
 * The language, the theme and the user are known only in the browser.
 * So the server draws the logo, and the page appears when the browser is ready.
 */
export function Providers({ children }: Props) {
  const isBrowser = useSyncExternalStore(neverChanges, () => true, () => false);
  return isBrowser ? <BrowserProviders>{children}</BrowserProviders> : <WaitingScreen />;
}

const neverChanges = () => () => {};

function BrowserProviders({ children }: Props) {
  // The function inside useState runs only once, when the site opens.
  const [i18n] = useState(() => {
    initTheme();
    return createI18n();
  });
  const [queryClient] = useState(createQueryClient);

  return (
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    </I18nextProvider>
  );
}
