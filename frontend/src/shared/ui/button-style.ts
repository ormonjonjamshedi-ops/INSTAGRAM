/** The look of a button. A disabled button is grey and cannot be pressed. */
export const mainButton =
  'cursor-pointer rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-on-accent disabled:cursor-not-allowed disabled:bg-surface disabled:text-muted';

/** Only small grey words, for the quiet actions of a comment. */
export const textButton =
  'cursor-pointer text-xs font-semibold text-muted hover:opacity-70 disabled:cursor-not-allowed disabled:opacity-50';

/** Спокойная кнопка с рамкой: для второго по важности действия. */
export const quietButton =
  'cursor-pointer rounded-lg border border-border px-4 py-2 text-sm font-semibold hover:bg-surface disabled:cursor-not-allowed disabled:text-muted';
