// The "Create" button. It opens a small window: a post, a reel, a story, a live broadcast or an ad.
import { CirclePlus, Clapperboard, Grid3x3, Megaphone, Radio, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLives } from '../features/lives/api';
import { NewStory } from '../features/stories/new-story';
import { CreateIcon } from '../shared/ui/icons';
import { iconStyle, itemStyle, nameStyle } from './item-style';

export function CreateMenu() {
  const { t } = useTranslation('shell');
  const isActive = /^\/create(\/|$)/.test(usePathname());
  const [isOpen, setIsOpen] = useState(false);
  const [isStory, setIsStory] = useState(false);
  const opener = useRef<HTMLButtonElement>(null);
  const isBold = isActive || isOpen;

  function closeOnEscape(key: string) {
    if (key !== 'Escape' || !isOpen) return;
    setIsOpen(false);
    opener.current?.focus();
  }

  return (
    <>
      <div className="relative md:h-full" onKeyDown={(event) => closeOnEscape(event.key)}>
        <button ref={opener} type="button" className={itemStyle} aria-expanded={isOpen} aria-current={isActive ? 'page' : undefined}
          onClick={() => setIsOpen(!isOpen)}>
          <CreateIcon filled={isBold} className={iconStyle} />
          <span className={`${nameStyle} ${isBold ? 'font-bold' : ''}`}>{t('menu.create')}</span>
        </button>
        {isOpen && (
          <>
            {/* An invisible layer over the whole page: a click on it closes the window. */}
            <div data-testid="create-backdrop" className="fixed inset-0" onClick={() => setIsOpen(false)} />
            <Choices onClose={() => setIsOpen(false)} onStory={() => { setIsOpen(false); setIsStory(true); }} />
          </>
        )}
      </div>
      {isStory && <NewStory onClose={() => { setIsStory(false); opener.current?.focus(); }} />}
    </>
  );
}

function Choices({ onClose, onStory }: { onClose: () => void; onStory: () => void }) {
  const { t } = useTranslation(['shell', 'lives']);
  const { data } = useLives(); // asked only while the window is open
  const link = (href: string, name: string, icon: LucideIcon) =>
    <li><Link href={href} className={lineStyle} onClick={onClose}><Line name={name} icon={icon} /></Link></li>;
  return (
    <div role="group" aria-label={t('menu.create')}
      className="absolute bottom-full left-1/2 mb-2 w-56 -translate-x-1/2 rounded-2xl border border-border bg-bg p-2 shadow-xl md:left-0 md:translate-x-0">
      <ul>
        {link('/create', t('creating.post'), Grid3x3)}
        {link('/create/reel', t('creating.reel'), Clapperboard)}
        <li><button type="button" className={lineStyle} onClick={onStory}><Line name={t('creating.story')} icon={CirclePlus} /></button></li>
        {/* Without the keys of LiveKit on the server there are no broadcasts (018-AC21). */}
        {data?.enabled && link('/live', t('lives:title'), Radio)}
        {link('/create/ad', t('creating.ad'), Megaphone)}
      </ul>
    </div>
  );
}

const lineStyle =
  'flex w-full cursor-pointer items-center justify-between gap-3 rounded-lg px-3 py-3 text-left text-sm transition-colors hover:bg-surface';

function Line({ name, icon: Icon }: { name: string; icon: LucideIcon }) {
  return <>{name}<Icon aria-hidden className="size-5" /></>;
}
