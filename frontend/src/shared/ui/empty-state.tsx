// A big icon in a circle with a text under it. Use it when a page has nothing to show.
import type { ComponentType, ReactNode } from 'react';

type EmptyStateProps = {
  icon: ComponentType<{ className?: string; strokeWidth?: number }>;
  title: string;
  heading?: 'h1' | 'h2'; // 'h2' when the page already has its own title
  children?: ReactNode; // for example, a button
};

export function EmptyState({ icon: Icon, title, heading: Heading = 'h1', children }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center gap-5 py-20 text-center">
      <div className="rounded-full border-2 border-text p-5">
        <Icon className="size-9" strokeWidth={1.25} />
      </div>
      <Heading className="text-2xl font-bold">{title}</Heading>
      {children}
    </div>
  );
}
