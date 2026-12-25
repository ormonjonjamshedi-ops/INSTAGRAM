// Значок репоста: две стрелки по кругу. Когда репост сделан, внутри стоит галочка.
import { Repeat } from 'lucide-react';

export function RepostIcon({ reposted, className }: { reposted: boolean; className: string }) {
  return (
    <Repeat aria-hidden className={className}>
      {reposted && <path data-testid="reposted" d="m9 12 2 2 4-4" />}
    </Repeat>
  );
}
