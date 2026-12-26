// The heart of a like. A post and a comment both use it.
import { Heart } from 'lucide-react';
import { useState, type ReactNode } from 'react';

/** The big heart that appears for a moment after two presses on a post or a reel. */
export const BigHeart = () => <Heart className="size-28 animate-big-heart fill-current text-like" />;

/** Beside a person who likes my story. */
export const LikedMark = ({ name }: { name: string }) => <Heart role="img" aria-label={name} className="size-5 shrink-0 fill-current text-like" />;

type HeartButtonProps = {
  liked: boolean;
  name: string; // for screen readers
  onPress: () => void;
  heartSize: string;
  className: string;
  children?: ReactNode; // the number beside the heart
};

export function HeartButton({ liked, name, onPress, heartSize, className, children }: HeartButtonProps) {
  const [presses, setPresses] = useState(0);

  function press() {
    setPresses(presses + 1);
    onPress();
  }
  const look = liked ? 'fill-current text-like' : '';
  const motion = presses > 0 ? 'motion-safe:animate-like' : ''; // a page that opens has no motion

  return (
    <button type="button" onClick={press} aria-label={name} title={name} className={`flex cursor-pointer items-center hover:opacity-70 ${className}`}>
      {/* A new key starts the motion again. */}
      <Heart key={presses} aria-hidden className={`${heartSize} ${look} ${motion}`} />
      {children}
    </button>
  );
}
