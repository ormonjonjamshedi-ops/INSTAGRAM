// Under my own post: start an ad for 1, 3 or 7 days, or stop it.
import { Megaphone } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { mainButton, quietButton } from '../../shared/ui/button-style';
import { postDate, type PostView } from '../post/api';
import { reasonOf, useSetAd } from './api';

const times = [1, 3, 7];

export function AdButton({ post }: { post: PostView }) {
  const { t } = useTranslation('ads');
  const [isOpen, setIsOpen] = useState(false); // choosing the time
  const [days, setDays] = useState(3);
  const { mutate, isPending, error, reset } = useSetAd(post.id, () => setIsOpen(false));
  const problem = error && <p role="alert" className="text-center text-xs text-muted">{t(reasonOf(error))}</p>;

  if (post.ad) {
    return (
      <div className="flex flex-col gap-2 pb-2">
        <p role="status" className="text-center text-sm font-semibold">{t('until', { date: postDate(post.ad.endsAt) })}</p>
        <button type="button" disabled={isPending} onClick={() => mutate(null)} className={quietButton}>{t('stop')}</button>
        {problem}
      </div>
    );
  }
  if (!isOpen) {
    return (
      <div className="pb-2">
        <button type="button" onClick={() => setIsOpen(true)} className={`flex w-full items-center justify-center gap-2 ${quietButton}`}>
          <Megaphone aria-hidden className="size-4" />
          {t('start')}
        </button>
      </div>
    );
  }
  return (
    <form onSubmit={(event) => { event.preventDefault(); mutate(days); }} className="mb-2 flex flex-col gap-3 rounded-lg border border-border p-4">
      <p className="text-sm text-muted">{t('about')}</p>
      <fieldset>
        <legend className="pb-2 text-sm font-semibold">{t('time')}</legend>
        <div className="flex gap-2">
          {times.map((number) => (
            <label key={number} className="relative flex-1 cursor-pointer rounded-lg border border-border py-2 text-center text-sm font-semibold hover:bg-surface has-checked:border-text has-checked:bg-surface has-focus-visible:outline-2 has-focus-visible:outline-accent">
              {/* autoFocus: the pressed button is gone, and the keyboard goes on from here. */}
              <input type="radio" name="days" autoFocus={number === days} className="sr-only" checked={number === days} onChange={() => setDays(number)} />
              {t('days', { number })}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="flex gap-2">
        <button type="submit" disabled={isPending} className={`flex-1 ${mainButton}`}>{t('go')}</button>
        <button type="button" disabled={isPending} onClick={() => { reset(); setIsOpen(false); }} className={`flex-1 ${quietButton}`}>{t('cancel')}</button>
      </div>
      {problem}
    </form>
  );
}
