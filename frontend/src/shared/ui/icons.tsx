// Our own icons. When a page is open, its icon is filled; the small detail inside gets the colour of the page.
import type { ReactNode } from 'react';

export type IconProps = { filled?: boolean; className?: string; strokeWidth?: number };

type FrameProps = IconProps & { lineOnly?: boolean; children: ReactNode };

function Frame({ filled = false, className, strokeWidth = 2, lineOnly = false, children }: FrameProps) {
  return (
    <svg aria-hidden data-filled={filled} viewBox="0 0 24 24" className={className} strokeWidth={filled && lineOnly ? 3 : strokeWidth}
      fill={filled && !lineOnly ? 'currentColor' : 'none'} stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
      {children}
    </svg>
  );
}

/** The colour of a line that lies on the shape. */
const lineOn = (filled?: boolean) => (filled ? 'stroke-bg' : '');

export function HomeIcon(props: IconProps) {
  return (
    <Frame {...props}>
      <path d="M3 10.6 12 3l9 7.6V20a1 1 0 0 1-1 1h-4.9v-5.4a3.1 3.1 0 0 0-6.2 0V21H4a1 1 0 0 1-1-1z" />
    </Frame>
  );
}

export function ReelsIcon(props: IconProps) {
  return (
    <Frame {...props}>
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <path d="M9.8 8.4v7.2l5.8-3.6z" className={props.filled ? 'fill-bg stroke-bg' : ''} />
    </Frame>
  );
}

export function MessagesIcon(props: IconProps) {
  return (
    <Frame {...props}>
      <path d="M20.6 4H3.6a.8.8 0 0 0-.6 1.4l6.5 6 1.9 8.3a.8.8 0 0 0 1.5.2l8.4-14.7a.8.8 0 0 0-.7-1.2z" />
      <path d="m9.5 11.4 5.2-3.1" className={lineOn(props.filled)} />
    </Frame>
  );
}

// Lines cannot be filled, so an open page makes them thicker.
export function SearchIcon({ filled, ...props }: IconProps) {
  return (
    <Frame {...props} lineOnly filled={filled}>
      <circle cx="10.5" cy="10.5" r="7.5" />
      <path d="m16 16 5 5" />
    </Frame>
  );
}

export function ExploreIcon(props: IconProps) {
  return (
    <Frame {...props}>
      <circle cx="12" cy="12" r="9.2" />
      <path d="m16.2 7.8-2.7 5.7-5.7 2.7 2.7-5.7z" className={props.filled ? 'fill-bg stroke-bg' : ''} />
    </Frame>
  );
}

export function HeartIcon(props: IconProps) {
  return (
    <Frame {...props}>
      <path d="M12 20.7 3.8 12.5a5.3 5.3 0 0 1 7.5-7.5l.7.7.7-.7a5.3 5.3 0 0 1 7.5 7.5z" />
    </Frame>
  );
}

export function RequestsIcon(props: IconProps) {
  return (
    <Frame {...props}>
      <circle cx="9" cy="7.5" r="4" />
      <path d="M2.5 20.5a6.5 6.5 0 0 1 13 0z" />
      <path d="M19 8v6M16 11h6" />
    </Frame>
  );
}

export function CreateIcon(props: IconProps) {
  return (
    <Frame {...props}>
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <path d="M12 8v8M8 12h8" className={lineOn(props.filled)} />
    </Frame>
  );
}

export function MoreIcon({ filled, ...props }: IconProps) {
  return (
    <Frame {...props} lineOnly filled={filled}>
      <path d="M3 5h18M3 12h18M3 19h18" />
    </Frame>
  );
}
