// A text of a person where @names and hashtags are links.
import Link from 'next/link';
import { profilePath } from '../profile/use-profile';
import { tagPath } from '../search/api';

const LINKS = /(#[\p{L}\p{M}\p{Nd}_]+|(?<![\p{L}\p{M}\p{Nd}_.+@-])@[a-z0-9._]+(?![a-z0-9._]*[\p{L}\p{M}\p{Nd}@…]))/iu;
const USERNAME = /^[a-z0-9._]{3,30}$/; // the same rule is on the server: user-rules.ts

type LinkedTextProps = {
  text: string;
  hashtags?: string[]; // the server says which words are hashtags, here we only find their places
};

export function LinkedText({ text, hashtags = [] }: LinkedTextProps) {
  return text.split(LINKS).map((part, i) => {
    if (part.startsWith('#')) {
      const tag = part.slice(1).normalize('NFC').toLowerCase().normalize('NFC');
      return hashtags.includes(tag) ? <TextLink key={i} href={tagPath(tag)}>{part}</TextLink> : part;
    }
    if (part.startsWith('@')) {
      const typed = part.replace(/\.+$/, ''); // the points at the end belong to the sentence
      const username = typed.slice(1).toLowerCase();
      // We do not ask whether this person exists: the page of the profile says it.
      if (USERNAME.test(username)) return [<TextLink key={i} href={profilePath(username)}>{typed}</TextLink>, part.slice(typed.length)];
    }
    return part;
  });
}

const TextLink = ({ href, children }: { href: string; children: string }) =>
  <Link href={href} className="font-semibold hover:opacity-80">{children}</Link>;
