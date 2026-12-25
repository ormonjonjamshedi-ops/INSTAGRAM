// The text of the search. It lives in the field and, a moment later, in the address: /search?q=anna
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';

const WAIT = 300; // milliseconds after the last letter

/** `text` is in the field, `wanted` is what we search for. */
export function useSearchText() {
  const router = useRouter();
  const address = useSearchParams().get('q') ?? '';
  const [text, setText] = useState(address);
  const [wanted, setWanted] = useState(address.trim());

  // The address changes in two ways: we have sent our own text there, or the person pressed "Search" in the menu.
  // Next.js needs a moment to change it, so we remember what we have sent.
  const [sent, setSent] = useState<string[]>([]);
  const [lastAddress, setLastAddress] = useState(address);
  if (address !== lastAddress) {
    setLastAddress(address);
    setSent(sent.slice(sent.indexOf(address) + 1));
    if (!sent.includes(address)) {
      setText(address);
      setWanted(address.trim());
    }
  }

  useEffect(() => {
    const next = text.trim();
    if (next === wanted) return;
    const timer = setTimeout(() => {
      setWanted(next);
      setSent((old) => [...old, next]);
      // replace: the Back button leaves the search and does not take the letters away one by one.
      router.replace(next ? `/search?q=${encodeURIComponent(next)}` : '/search', { scroll: false });
    }, WAIT);
    return () => clearTimeout(timer);
  }, [text, wanted, router]);

  return { text, setText, wanted };
}
