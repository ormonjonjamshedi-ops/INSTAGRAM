// The logo of the site. The pictures are copies of the files in design/logo/v3.
// Their colours stay inside the pictures: the rest of the site is white, black and one blue.
import { APP_NAME } from './brand';
import { nameStyle } from './item-style';

const logoMark = '/logo-mark.svg'; // the files are in public/
const logoWordmark = '/logo-wordmark.svg';

/** The written name for the pages without a menu. If the picture does not load, the browser writes the name as text. */
export function LogoName({ className }: { className: string }) {
  return <img src={logoWordmark} alt={APP_NAME} className={`w-auto text-4xl font-bold ${className}`} />;
}

/** The logo of the menu: the icon. The written name appears next to it when the menu opens. */
export function MenuLogo() {
  return (
    <div className="flex items-center gap-3 overflow-hidden py-2 md:px-2 md:pt-4 md:pb-4">
      <img src={logoMark} alt={APP_NAME} className="size-8 shrink-0" />
      {/* The icon already has the name for screen readers, so this picture is silent. */}
      <img src={logoWordmark} alt="" className={`${nameStyle} md:h-8 md:max-w-none md:shrink-0`} />
    </div>
  );
}
