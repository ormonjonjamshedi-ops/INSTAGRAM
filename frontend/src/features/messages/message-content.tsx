// What is inside a message: a text, a photo, a video, a voice or a post.
import Link from 'next/link';
import { useTranslation } from 'react-i18next';
import { Avatar } from '../../shared/ui/avatar';
import { postPath } from '../post/api';
import type { Content, Message } from './api';
import { textStyle } from './bubble-style';
import { VoicePlayer } from './voice-player';

type MessageContentProps = { content: Content; isMine: boolean };

export function MessageContent({ content: { kind, text, file, post }, isMine }: MessageContentProps) {
  const { t } = useTranslation('messages');
  if (kind === 'POST') return post ? <PostLook post={post} /> : <p className={`italic ${textStyle(isMine)}`}>{t('postGone')}</p>;
  if (file) return <FileLook file={file} isMine={isMine} />;
  return <p className={textStyle(isMine)}>{text}</p>;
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
function PostLook({ post: { id, author, caption, cover } }: { post: NonNullable<Message['post']> }) {
  return (
    <Link href={postPath(id)} className="block w-60 max-w-[75%] overflow-hidden rounded-2xl border border-border bg-surface text-sm hover:opacity-80">
      <span className="flex items-center gap-2 p-3">
        <Avatar url={author.avatarUrl} className="size-7" />
        <b className="truncate font-semibold">{author.username}</b>
      </span>
      {cover?.kind === 'IMAGE' && <img src={cover.url} alt="" className="aspect-square w-full object-cover" />}
      {cover?.kind === 'VIDEO' && <video src={cover.url} aria-hidden muted playsInline preload="metadata" className="aspect-square w-full object-cover" />}
      {caption && <span className="m-3 line-clamp-2 wrap-anywhere">{caption}</span>}
    </Link>
  );
}
