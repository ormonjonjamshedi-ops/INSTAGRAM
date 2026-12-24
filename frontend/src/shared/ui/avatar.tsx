// A round picture of a person. Feature 003 will show the real photo here.
export function Avatar({ className }: { className: string }) {
  return (
    <svg aria-hidden viewBox="0 0 40 40" className={`shrink-0 rounded-full bg-surface ${className}`}>
      <circle cx="20" cy="15.5" r="7" className="fill-muted" />
      <path d="M6.5 36a13.5 12 0 0 1 27 0 20 20 0 0 1-27 0z" className="fill-muted" />
    </svg>
  );
}
