// A round picture of a person. Without a photo it is a simple grey figure.
type AvatarProps = { url?: string | null; className: string };

export function Avatar({ url, className }: AvatarProps) {
  // The name of the person is always written next to it, so screen readers skip the picture.
  if (url) return <img src={url} alt="" className={`shrink-0 rounded-full bg-surface object-cover ${className}`} />;

  return (
    <svg aria-hidden viewBox="0 0 40 40" className={`shrink-0 rounded-full bg-surface ${className}`}>
      <circle cx="20" cy="15.5" r="7" className="fill-muted" />
      <path d="M6.5 36a13.5 12 0 0 1 27 0 20 20 0 0 1-27 0z" className="fill-muted" />
    </svg>
  );
}
