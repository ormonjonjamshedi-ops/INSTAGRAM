// The text of a reel: one line, and all of it after a press. Hashtags are links.
import Link from 'next/link';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { PostView } from '../post/api';
import { tagPath } from '../search/api';

const SHORT = 60; // letters

export function ReelCaption({ post: { caption, hashtags } }: { post: PostView }) {
  const { t } = useTranslation('reels');
  const [isOpen, setIsOpen] = useState(false);
  if (!caption) return null;
  const isLong = caption.length > SHORT || caption.includes('\n');
  const text = isOpen || !isLong ? caption : `${[...caption.split('\n')[0]!].slice(0, SHORT).join('')}…`;

  return (
    <div data-scrolls={isOpen ? '' : undefined} className={`max-w-full ${isOpen ? 'max-h-[40dvh] overflow-y-auto overscroll-contain' : ''}`}>
      <p className="inline wrap-anywhere whitespace-pre-line">{withLinks(text, hashtags)}</p>
      {isLong && (
        <button type="button" aria-expanded={isOpen} onClick={() => setIsOpen(!isOpen)} className="ml-1.5 cursor-pointer font-semibold opacity-80 hover:opacity-60">
          {isOpen ? t('caption.less') : t('caption.more')}
        </button>
      )}
    </div>
  );
}

/** The server says which words are hashtags, here we only find their places. */
function withLinks(text: string, hashtags: string[]) {
  return text.split(/(#[\p{L}\p{M}\p{Nd}_]+)/u).map((part, i) => {
    const name = part.slice(1).normalize('NFC').toLowerCase().normalize('NFC');
    if (!part.startsWith('#') || !hashtags.includes(name)) return part;
    return <Link key={i} href={tagPath(name)} className="font-semibold hover:opacity-80">{part}</Link>;
  });
}
