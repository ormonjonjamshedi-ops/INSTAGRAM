// "Share" of a reel or a story: choose people, write a text if you want, send. Or copy the link of a reel.
import { Check, Link as LinkIcon, LoaderCircle, Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { mainButton, quietButton } from '../../shared/ui/button-style';
import { Avatar } from '../../shared/ui/avatar';
import { useMe } from '../auth/use-me';
import { usePeople, type Card } from '../follow/api';
import { useConversations, withoutRepeats } from '../messages/api';
import { useSendPost, type Shared } from '../messages/send-post';
import { reelPath } from './api';
import { SmallWindow } from './reel-window';

const MAX_PEOPLE = 10;
const MAX_TEXT = 1000;
const MAX_SEARCH = 100; // the server takes no more
const WAIT = 300; // milliseconds after the last letter

type ReelShareProps = { what: Shared; onClose: () => void; onSent: () => void };

export function ReelShare({ what, onClose, onSent }: ReelShareProps) {
  const { t } = useTranslation(['messages', 'reels', 'stories']);
  const [search, setSearch] = useState('');
  const [wanted, setWanted] = useState('');
  const [text, setText] = useState('');
  const [chosen, setChosen] = useState<Card[]>([]);
  const { state, lost, sendTo } = useSendPost(what);
  const isSending = state === 'sending';

  useEffect(() => {
    const timer = setTimeout(() => setWanted(search.trim()), WAIT);
    return () => clearTimeout(timer);
  }, [search]);

  const isChosen = (person: Card) => chosen.some(({ id }) => id === person.id);
  const change = (person: Card) =>
    setChosen(isChosen(person) ? chosen.filter(({ id }) => id !== person.id) : [...chosen, person]);

  async function send(people: Card[]) {
    if ((await sendTo(people, text)).length === 0) onSent();
  }

  const isAfterSending = lost.length > 0;
  const onlyThis = 'storyId' in what ? t('stories:share.onlyStory') : t('reels:share.onlyReel');
  return (
    <SmallWindow title={t('share.title')} onClose={onClose} height="h-[75dvh] md:h-[min(40rem,85dvh)]"
      footer={isAfterSending ? undefined : chosen.length === 0 ? ('postId' in what ? <CopyReelLink postId={what.postId} /> : undefined) : (
        <form className="flex flex-col gap-3" onSubmit={(event) => { event.preventDefault(); void send(chosen); }}>
          {chosen.length >= MAX_PEOPLE && <p role="status" className="text-center text-xs text-muted">{t('share.tooMany', { max: MAX_PEOPLE })}</p>}
          <input value={text} onChange={(event) => setText(event.target.value)} maxLength={MAX_TEXT} disabled={isSending} autoComplete="off"
            aria-label={t('field')} placeholder={t('field')} className="bg-bg text-base outline-none! placeholder:text-muted" />
          <button disabled={isSending} className={`w-full ${mainButton}`}>{isSending ? t('sending') : t('share.send', { number: chosen.length })}</button>
        </form>
      )}>
      {isAfterSending ? (
        <div role="alert" className="space-y-3 py-4 text-sm">
          <p className="font-semibold">{t('share.lost')}</p>
          <ul className="space-y-1 wrap-anywhere">
            {lost.map(({ person, reason, hasPost }) => (
              <li key={person.id}>{person.username}: {hasPost && `${onlyThis}. `}{t(`failed.${reason ?? 'failed'}`)}</li>
            ))}
          </ul>
          <button type="button" disabled={isSending} onClick={() => void send(lost.map(({ person }) => person))} className={mainButton}>
            {isSending ? t('sending') : t('retry')}
          </button>
        </div>
      ) : (
        <>
          <label className="sticky top-0 z-10 mb-3 flex items-center gap-2 rounded-xl bg-surface px-3 focus-within:outline-2 focus-within:outline-accent">
            <Search aria-hidden className="size-4 shrink-0 text-muted" />
            <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} maxLength={MAX_SEARCH} autoComplete="off"
              aria-label={t('find')} placeholder={t('find')} className="min-w-0 flex-1 bg-surface py-2.5 text-base outline-none! placeholder:text-muted" />
          </label>
          <People search={wanted} chosen={chosen} isLocked={isSending} onChange={change} />
        </>
      )}
    </SmallWindow>
  );
}

type PeopleProps = { search: string; chosen: Card[]; isLocked: boolean; onChange: (person: Card) => void };

/** People as round photos. Without a search: first those I write with, then those I follow. */
function People({ search, chosen, isLocked, onChange }: PeopleProps) {
  const { t } = useTranslation(['messages', 'reels', 'follow']);
  const me = useMe();
  const chats = useConversations('main');
  const list = usePeople(search ? `/search/people?q=${encodeURIComponent(search)}` : `/users/${me?.username}/following`);

  const friends = search ? [] : (chats.data?.pages ?? []).flatMap((part) => part.items).flatMap(({ person }) => person ?? []);
  const known = withoutRepeats<Card>([...friends, ...(list.items ?? [])]).filter(({ id }) => id !== me?.id);
  // A person found by a search stays in sight after the search is cleared.
  const found = search ? [] : chosen.filter(({ id }) => !known.some((person) => person.id === id));
  const people = [...found, ...known];

  if (!list.items && !list.error) {
    return <p role="status" className="py-10"><LoaderCircle aria-hidden className="mx-auto size-7 animate-spin text-muted" /><span className="sr-only">{t('follow:loading')}</span></p>;
  }
  return (
    <>
      {people.length === 0 && !list.error && <p className="py-10 text-center text-sm text-muted">{t(search ? 'nobody' : 'typeName')}</p>}
      <ul aria-label={t('reels:share.people')} className="grid grid-cols-3 gap-x-2 gap-y-4 md:grid-cols-4">
        {people.map((person) => {
          const isChosen = chosen.some(({ id }) => id === person.id);
          return (
            <li key={person.id}>
              <button type="button" role="checkbox" aria-checked={isChosen} aria-label={t('share.pick', { name: person.username })}
                disabled={isLocked || (!isChosen && chosen.length >= MAX_PEOPLE)} onClick={() => onChange(person)}
                className="flex w-full cursor-pointer flex-col items-center gap-1.5 rounded-xl p-1 text-center text-xs hover:opacity-80 disabled:cursor-not-allowed disabled:opacity-40">
                <span className="relative">
                  <Avatar url={person.avatarUrl} className="size-18" />
                  {isChosen && (
                    <span className="absolute right-0 bottom-0 rounded-full border-2 border-bg bg-accent p-0.5 text-on-accent"><Check aria-hidden className="size-4" strokeWidth={3} /></span>
                  )}
                </span>
                <span className="line-clamp-2 w-full wrap-anywhere">{person.fullName || person.username}</span>
              </button>
            </li>
          );
        })}
      </ul>
      {list.error && (
        <div role="alert" className="flex flex-col items-center gap-3 py-6 text-sm text-muted">
          {t('follow:listFailed')}
          <button type="button" onClick={list.retry} className={quietButton}>{t('retry')}</button>
        </div>
      )}
      {!list.error && list.hasMore && (
        <button type="button" disabled={list.isLoadingMore} onClick={list.loadMore} className={`mt-4 w-full ${quietButton}`}>{t('more')}</button>
      )}
    </>
  );
}

function CopyReelLink({ postId }: { postId: string }) {
  const { t } = useTranslation('post');
  const [result, setResult] = useState<'done' | 'failed' | null>(null);

  async function copy() {
    setResult(null);
    try {
      // An old browser or a site without https has no clipboard. Then this line fails too.
      await navigator.clipboard.writeText(window.location.origin + reelPath(postId));
      setResult('done');
    } catch {
      setResult('failed');
    }
  }

  return (
    <div className="flex items-center gap-4 text-sm">
      <button type="button" onClick={() => void copy()} className="flex cursor-pointer items-center gap-3 font-semibold hover:opacity-70">
        <span className="rounded-full bg-surface p-3">{result === 'done' ? <Check aria-hidden className="size-5" /> : <LinkIcon aria-hidden className="size-5" />}</span>
        {t('share.copy')}
      </button>
      {result === 'done' && <span role="status" className="text-muted">{t('share.done')}</span>}
      {result === 'failed' && <span role="alert" className="text-muted">{t('share.failed')}</span>}
    </div>
  );
}
