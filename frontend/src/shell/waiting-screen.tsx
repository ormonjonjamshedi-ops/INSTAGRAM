// The logo in the middle of the screen while the site does not know yet who you are.
import type { ReactNode } from 'react';
import { LogoName } from './logo';

export function WaitingScreen({ children }: { children?: ReactNode }) {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-6 p-4">
      <LogoName className="h-16" />
      {children}
    </main>
  );
}
