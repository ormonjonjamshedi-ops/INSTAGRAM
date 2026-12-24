// The tests use this file instead of "next/link": a click changes the address without loading the page.
import type { ComponentProps, MouseEvent } from 'react';
import { useRouter } from './next-navigation';

export default function Link({ href = '/', onClick, ...rest }: ComponentProps<'a'>) {
  const router = useRouter();

  function open(event: MouseEvent<HTMLAnchorElement>) {
    onClick?.(event);
    event.preventDefault();
    router.push(href);
  }

  return <a {...rest} href={href} onClick={open} />;
}
