// Общий вид обеих страниц эфира: тёмное окно с видео, а поверх него сердца и текст вместо чёрного экрана.
import { Eye, Heart } from 'lucide-react';
import type { ReactNode, Ref } from 'react';
import { useTranslation } from 'react-i18next';

type LiveFrameProps = {
  label: string;
  videoRef: Ref<HTMLVideoElement>;
  isMine?: boolean; // себя человек видит как в зеркале и без звука
  onPlaying?: () => void;
  /** Число зрителей. Его нет, пока эфир не идёт. */
  viewers?: number;
  hearts?: string[];
  onHeartGone?: (id: string) => void;
  message?: ReactNode;
  children?: ReactNode;
};

export function LiveFrame({ label, videoRef, isMine, onPlaying, viewers, hearts = [], onHeartGone, message, children }: LiveFrameProps) {
  const { t } = useTranslation('lives');
  return (
    <div className="always-dark relative mx-auto flex h-[52dvh] w-full max-w-[480px] items-center justify-center overflow-hidden rounded-xl bg-bg text-text">
      <video ref={videoRef} aria-label={label} autoPlay playsInline muted={isMine} onPlaying={onPlaying}
        className={`size-full object-contain ${isMine ? '-scale-x-100' : ''}`} />
      {viewers !== undefined && (
        <div className="absolute top-3 left-3 flex gap-2 text-xs font-bold">
          <span className="rounded bg-accent px-2 py-0.5 text-on-accent">{t('live')}</span>
          <span className="flex items-center gap-1 rounded bg-bg/70 px-2 py-0.5">
            <Eye aria-hidden className="size-3.5" />
            <span className="sr-only">{t('viewers')} </span>{viewers}
          </span>
        </div>
      )}
      {hearts.map((id) => (
        <Heart key={id} aria-hidden data-heart onAnimationEnd={() => onHeartGone?.(id)} style={{ right: `${placeOf(id)}%` }}
          className="animate-live-heart pointer-events-none absolute bottom-3 size-8 fill-current text-like" />
      ))}
      {children}
      {message && <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-bg/80 px-6 text-center">{message}</div>}
    </div>
  );
}

/** Каждое сердце поднимается на своём месте: от 4 до 24 процентов от правого края. */
const placeOf = (id: string) => 4 + ([...id].reduce((sum, letter) => sum + letter.charCodeAt(0), 0) % 21);
