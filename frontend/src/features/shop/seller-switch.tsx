// "I am a seller" in the settings. It is saved at once.
import Link from 'next/link';
import { useTranslation } from 'react-i18next';
import { useMe } from '../auth/use-me';
import { ActionError } from '../follow/follow-button';
import { useProfile } from '../profile/use-profile';
import { useSetSeller } from './api';

export function SellerSwitch() {
  const { t } = useTranslation('shop');
  const me = useMe();
  const { data: profile } = useProfile(me?.username ?? '');
  const save = useSetSeller();
  if (profile?.isSeller === undefined) return null; // still loading, or an older server without the shop

  const { isSeller } = profile;
  return (
    <div className="mb-10">
      <div className="flex items-center justify-between gap-4">
        <span id="seller-name" className="font-semibold">{t('seller.title')}</span>
        <button type="button" role="switch" aria-checked={isSeller} aria-labelledby="seller-name" aria-describedby="seller-text"
          disabled={save.isPending} onClick={() => save.mutate(!isSeller)}
          className={`h-7 w-12 shrink-0 cursor-pointer rounded-full border border-border p-0.5 transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${isSeller ? 'bg-accent' : 'bg-surface'}`}>
          <span className={`block size-5 rounded-full transition-transform ${isSeller ? 'translate-x-5 bg-on-accent' : 'bg-muted'}`} />
        </button>
      </div>
      <p id="seller-text" className="mt-2 text-sm text-muted">{t(isSeller ? 'seller.on' : 'seller.off')}</p>
      {isSeller && <Link href="/shop/new" className="mt-2 inline-block text-sm font-semibold text-accent hover:opacity-70">{t('new')}</Link>}
      {save.isError && <ActionError />}
    </div>
  );
}
