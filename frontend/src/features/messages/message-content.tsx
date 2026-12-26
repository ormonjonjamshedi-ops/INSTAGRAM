// What is inside a message: a text, a photo, a video, a voice, a post or a story.
import { Clapperboard, Play } from 'lucide-react';
import Link from 'next/link';
import { useTranslation } from 'react-i18next';
import { Avatar } from '../../shared/ui/avatar';
import { postPath } from '../post/api';
import { LinkedText } from '../post/linked-text';
import { usePriceText } from '../shop/price';
import { reelPath } from '../reels/api';
import type { Content, Message, PostLook as Look } from './api';
import { textStyle } from './bubble-style';
import { OnceName } from './once-look';
import { StoryLook } from './story-look';
import { VoicePlayer } from './voice-player';

type MessageContentProps = { content: Content; isMine: boolean };

export function MessageContent({ content: { kind, text, file, once, post, story }, isMine }: MessageContentProps) {
  const { t } = useTranslation('messages');
  if (kind === 'POST') return post ? (post.isReel ? <ReelLook post={post} /> : <PostLook post={post} />) : <p className={`italic ${textStyle(isMine)}`}>{t('postGone')}</p>;
  if (kind === 'STORY') return <StoryLook story={story} text={text} isMine={isMine} />;
  if (once) return <div className={textStyle(isMine)}><OnceName kind={once.kind} /></div>;
  if (file) return <FileLook file={file} isMine={isMine} />;
  return <p className={textStyle(isMine)}><LinkedText text={text ?? ''} /></p>;
}

const frame = 'max-h-80 max-w-full rounded-2xl border border-border bg-surface';

function FileLook({ file: { kind, url, width, height, durationSec }, isMine }: { file: NonNullable<Message['file']>; isMine: boolean }) {
  const { t } = useTranslation('messages');
  if (kind === 'AUDIO') return <div className={textStyle(isMine)}><VoicePlayer url={url} seconds={durationSec ?? 0} /></div>;
  // Width and height tell the browser the shape, so the page does not jump while the file loads.
  if (kind === 'VIDEO') {
    return <video src={url} width={width} height={height} aria-label={t('video')} controls playsInline preload="metadata" className={`h-auto w-auto min-w-0 md:max-w-[75%] ${frame}`} />;
  }
  return (
    <a href={url} target="_blank" rel="noreferrer" className="min-w-0 max-w-[75%]">
      <img src={url} width={width} height={height} alt={t('photo')} className={`h-auto w-auto ${frame}`} />
    </a>
  );
}

/** The short look of a post. The whole post is one press away. */
function PostLook({ post: { id, author, caption, cover, product } }: { post: Look }) {
  const priceText = usePriceText();
  return (
    <Link href={postPath(id)} className="block w-60 max-w-[75%] overflow-hidden rounded-2xl border border-border bg-surface text-sm hover:opacity-80">
      <span className="flex items-center gap-2 p-3">
        <Avatar url={author.avatarUrl} className="size-7" />
        <b className="truncate font-semibold">{author.username}</b>
      </span>
      {cover?.kind === 'IMAGE' && <img src={cover.url} alt="" className="aspect-square w-full object-cover" />}
      {cover?.kind === 'VIDEO' && <video src={cover.url} aria-hidden muted playsInline preload="metadata" className="aspect-square w-full object-cover" />}
      {product && (
        <span className="block px-3 pt-3 last:pb-3">
          <span className="line-clamp-2 wrap-anywhere">{product.title}</span>
          <b className="block">{priceText(product)}</b>
        </span>
      )}
      {caption && <span className="m-3 line-clamp-2 wrap-anywhere">{caption}</span>}
    </Link>
  );
}

/** A reel is high and narrow, like on its own screen. A press opens it there. */
function ReelLook({ post: { id, author, caption, cover } }: { post: Look }) {
  const { t } = useTranslation('messages');
  return (
    <Link href={reelPath(id)} aria-label={t('reelOf', { name: author.username })}
      className="always-dark relative block aspect-[9/16] w-48 max-w-[75%] overflow-hidden rounded-2xl bg-bg text-sm text-text hover:opacity-90">
      {/* #t: a phone shows the first picture of the video only when it is asked for a moment */}
      {cover && <video src={`${cover.url}#t=0.1`} aria-hidden muted playsInline preload="metadata" className="size-full object-cover" />}
      <span className="on-video absolute inset-x-0 top-0 flex items-center gap-2 bg-linear-to-b from-bg/60 to-transparent p-2.5 pb-6">
        <Avatar url={author.avatarUrl} className="size-7" />
        <b className="min-w-0 flex-1 truncate font-semibold">{author.username}</b>
        <Clapperboard aria-hidden className="size-4 shrink-0" />
      </span>
      <Play aria-hidden className="on-video absolute inset-0 m-auto size-10 fill-current" />
      {caption && (
        <span className="on-video absolute inset-x-0 bottom-0 bg-linear-to-t from-bg/70 to-transparent p-2.5 pt-8 text-xs">
          <span className="line-clamp-2 wrap-anywhere">{caption}</span>
        </span>
      )}
    </Link>
  );
}
