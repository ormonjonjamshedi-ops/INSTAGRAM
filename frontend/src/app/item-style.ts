/** The look of one menu item. Links and the "More" button share it. */
export const itemStyle =
  'group flex w-full cursor-pointer items-center justify-center gap-4 overflow-hidden rounded-lg p-2.5 md:h-full md:justify-start md:px-3 md:py-0 transition-colors hover:bg-surface active:opacity-60';

/** The icon grows a little when the mouse is over the item. */
export const iconStyle = 'size-6 shrink-0 transition-transform group-hover:scale-105';

/**
 * The name of the item. Phone: only for screen readers.
 * Computer: it appears when the menu opens (mouse over, keyboard, or the "More" window).
 */
export const nameStyle =
  'sr-only whitespace-nowrap transition-opacity duration-200 md:not-sr-only md:opacity-0 md:group-hover/menu:opacity-100 md:group-has-focus-visible/menu:opacity-100 md:group-has-aria-expanded/menu:opacity-100';
