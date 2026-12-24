// The root of the site: turns on the theme, the translations, the data and the pages.
import { QueryClientProvider } from '@tanstack/react-query';
import { useState } from 'react';
import { I18nextProvider } from 'react-i18next';
import type { createMemoryRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { createQueryClient } from '../shared/api/query-client';
import { createI18n } from '../shared/i18n';
import { initTheme } from '../shared/theme/theme';

type AppProps = { router: ReturnType<typeof createMemoryRouter> };

export function App({ router }: AppProps) {
  // The function inside useState runs only once, when the site opens.
  const [i18n] = useState(() => {
    initTheme();
    return createI18n();
  });
  const [queryClient] = useState(createQueryClient);

  return (
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    </I18nextProvider>
  );
}
