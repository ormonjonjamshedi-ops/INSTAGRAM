// The logo of the site: the blue icon and the written name. The shapes come from design/logo/v2.
import { APP_NAME } from './brand';

type PictureProps = { className: string };

/** The icon: the letter L is the corner of a photo frame, the dot is the moment. */
export function LogoIcon({ className }: PictureProps) {
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true" className={className}>
      <rect width="64" height="64" rx="17" className="fill-accent" />
      <path d="M19 17V45H47" fill="none" strokeWidth="8.5" strokeLinecap="round" strokeLinejoin="round" className="stroke-on-accent" />
      <circle cx="41" cy="25" r="7.5" className="fill-on-accent" />
    </svg>
  );
}

/** The name written by hand. It takes the colour of the text, so it is good in both themes. */
export function LogoName({ className }: PictureProps) {
  return (
    <svg viewBox="0 0 286 92" aria-hidden="true" className={className}>
      <path fill="none" stroke="currentColor" strokeWidth="7.5" strokeLinecap="round" strokeLinejoin="round"
        d="M17 47C34 45 52 28 50 14C48 4 36 6 32 22C27 42 28 62 18 75C13 82 5 80 6 74C8 66 22 69 32 73C44 78 56 83 69 72M100 51C88 41 67 50 67 66C67 83 90 84 99 61M102 47C99 60 94 80 104 80C113 80 121 66 127 53C135 35 145 10 136 8C126 8 124 50 121 80C124 62 135 46 145 48C156 51 143 80 155 80C163 80 171 68 176 56C180 46 190 53 205 48L177 79C188 72 197 84 208 79C216 76 220 73 223 69M254 51C242 41 221 50 221 66C221 83 244 84 253 61M256 47C253 60 248 80 258 80C266 80 273 74 279 66" />
    </svg>
  );
}

/** The logo of the menu. In the narrow column (768–1279 px) the name stands under the icon. */
export function MenuLogo() {
  return (
    <div className="flex items-center gap-2 py-2 md:flex-col md:gap-1.5 md:pt-4 md:pb-4 xl:flex-row xl:gap-3 xl:px-3">
      <LogoIcon className="size-7 shrink-0 xl:size-9" />
      <LogoName className="h-7 w-auto md:h-auto md:w-full xl:h-10 xl:w-auto" />
      <span className="sr-only">{APP_NAME}</span>
    </div>
  );
}
