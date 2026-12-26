// The text of a reel: one line, and all of it after a press. @names and hashtags are links.
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { PostView } from '../post/api';
import { LinkedText } from '../post/linked-text';

const SHORT = 60; // letters

export function ReelCaption({ post: { caption, hashtags } }: { post: PostView }) {
  const { t } = useTranslation('reels');
  const [isOpen, setIsOpen] = useState(false);
  if (!caption) return null;
  const isLong = caption.length > SHORT || caption.includes('\n');
  const text = isOpen || !isLong ? caption : `${[...caption.split('\n')[0]!].slice(0, SHORT).join('')}…`;

  return (
    <div data-scrolls={isOpen ? '' : undefined} className={`max-w-full ${isOpen ? 'max-h-[40dvh] overflow-y-auto overscroll-contain' : ''}`}>
      <p className="inline wrap-anywhere whitespace-pre-line"><LinkedText text={text} hashtags={hashtags} /></p>
      {isLong && (
        <button type="button" aria-expanded={isOpen} onClick={() => setIsOpen(!isOpen)} className="ml-1.5 cursor-pointer font-semibold opacity-80 hover:opacity-60">
          {isOpen ? t('caption.less') : t('caption.more')}
        </button>
      )}
    </div>
  );
}
