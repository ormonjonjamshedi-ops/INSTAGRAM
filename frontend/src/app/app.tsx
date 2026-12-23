import { useState } from 'react';
import { I18nextProvider } from 'react-i18next';
import type { createMemoryRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { createI18n } from '../shared/i18n';
import { initTheme } from '../shared/theme/theme';

export function App({ router }: { router: ReturnType<typeof createMemoryRouter> }) {
  const [i18n] = useState(() => {
    initTheme();
    return createI18n();
  });
  return (
    <I18nextProvider i18n={i18n}>
      <RouterProvider router={router} />
    </I18nextProvider>
  );
}
