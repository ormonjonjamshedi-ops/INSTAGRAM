// A big icon in a circle with a text under it. Use it when a page has nothing to show.
import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

type EmptyStateProps = {
  icon: LucideIcon;
  title: string;
  children?: ReactNode; // for example, a button
};

export function EmptyState({ icon: Icon, title, children }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center gap-5 py-20 text-center">
      <div className="rounded-full border-2 border-text p-5">
        <Icon aria-hidden className="size-9" strokeWidth={1.25} />
      </div>
      <h1 className="text-2xl font-bold">{title}</h1>
      {children}
    </div>
  );
}
