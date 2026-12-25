// One line of a menu inside a window: an icon and a text.
import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

type MenuLineProps = { icon?: LucideIcon; onPress: () => void; isDisabled?: boolean; children: ReactNode };

export function MenuLine({ icon: Icon, onPress, isDisabled, children }: MenuLineProps) {
  return (
    <button type="button" disabled={isDisabled} onClick={onPress}
      className="flex w-full cursor-pointer items-center gap-3 rounded-lg px-3 py-3 text-left text-sm font-semibold hover:bg-surface disabled:cursor-not-allowed disabled:opacity-50">
      {Icon && <Icon aria-hidden className="size-5" />}
      {children}
    </button>
  );
}
