// The logo of the site. The shape comes from design/logo/v2/logo-mark.svg.
import { APP_NAME } from './brand';

/** The icon: the letter L is the corner of a photo frame, the dot is the moment. */
export function LogoIcon({ className }: { className: string }) {
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true" className={className}>
      <rect width="64" height="64" rx="17" className="fill-accent" />
      <path d="M19 17V45H47" fill="none" strokeWidth="8.5" strokeLinecap="round" strokeLinejoin="round" className="stroke-on-accent" />
      <circle cx="41" cy="25" r="7.5" className="fill-on-accent" />
    </svg>
  );
}

/** The logo of the menu: only the icon. Screen readers still hear the name. */
export function MenuLogo() {
  return (
    <div className="flex items-center py-2 md:justify-center md:pt-4 md:pb-4 xl:justify-start xl:px-3">
      <LogoIcon className="size-8 shrink-0 xl:size-9" />
      <span className="sr-only">{APP_NAME}</span>
    </div>
  );
}
