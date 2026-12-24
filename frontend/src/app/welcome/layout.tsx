// The steps after the registration need a logged-in user, but have no menu.
import type { ReactNode } from 'react';
import { RequireUser } from '../../features/auth/guards';

export default function WelcomeLayout({ children }: { children: ReactNode }) {
  return <RequireUser>{children}</RequireUser>;
}
