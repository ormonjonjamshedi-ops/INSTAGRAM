// Общий вид обеих страниц эфира: тёмное окно с видео, а поверх него текст вместо чёрного экрана.
import type { ReactNode, Ref } from 'react';

type LiveFrameProps = {
  label: string;
  videoRef: Ref<HTMLVideoElement>;
  isMine?: boolean; // себя человек видит как в зеркале и без звука
  onPlaying?: () => void;
  badge?: ReactNode;
  message?: ReactNode;
};

export function LiveFrame({ label, videoRef, isMine, onPlaying, badge, message }: LiveFrameProps) {
  return (
    <div className="always-dark relative mx-auto flex h-[65dvh] w-full max-w-[480px] items-center justify-center overflow-hidden rounded-xl bg-bg text-text">
      <video ref={videoRef} aria-label={label} autoPlay playsInline muted={isMine} onPlaying={onPlaying}
        className={`size-full object-contain ${isMine ? '-scale-x-100' : ''}`} />
      {badge && <span className="absolute top-3 left-3 rounded bg-accent px-2 py-0.5 text-xs font-bold text-on-accent">{badge}</span>}
      {message && <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-bg/80 px-6 text-center">{message}</div>}
    </div>
  );
}
