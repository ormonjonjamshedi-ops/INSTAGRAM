// The logo of the site. The picture is a copy of design/logo/v3/logo-mark.svg.
// Its colours stay inside the picture: the rest of the site is white, black and one blue.
import { APP_NAME } from './brand';
import logoMark from './logo-mark.svg';

/** The logo of the menu: only the icon. Screen readers hear the name. */
export function MenuLogo() {
  return (
    <div className="flex items-center py-2 md:px-2 md:pt-4 md:pb-4">
      <img src={logoMark} alt={APP_NAME} className="size-8 shrink-0" />
    </div>
  );
}
