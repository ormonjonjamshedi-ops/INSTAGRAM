// The search field and the found people inside a window. An empty field shows the people I follow, or `start`.
import { useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useMe } from '../auth/use-me';
import { usePeople, type Card } from '../follow/api';
import { PeopleList } from '../follow/people-list';

const WAIT = 300; // milliseconds after the last letter
const MAX_LENGTH = 100; // the server takes no more

type FindPeopleProps = { text: string; onText: (text: string) => void; action: (person: Card) => ReactNode; start?: ReactNode };

export function FindPeople({ text, onText, action, start }: FindPeopleProps) {
  const { t } = useTranslation('messages');
  const [wanted, setWanted] = useState(text.trim());
  useEffect(() => {
    const timer = setTimeout(() => setWanted(text.trim()), WAIT);
    return () => clearTimeout(timer);
  }, [text]);

  return (
    <>
      <input type="search" value={text} onChange={(event) => onText(event.target.value)} maxLength={MAX_LENGTH} autoFocus autoComplete="off"
        aria-label={t('find')} placeholder={t('find')} className="border-b border-border bg-bg px-4 py-3 text-base outline-none! placeholder:text-muted focus-visible:border-accent" />
      <div className="min-h-60 flex-1 overflow-y-auto px-4 py-2">
        {start && !wanted ? start : <Found text={wanted} action={action} />}
      </div>
    </>
  );
}

function Found({ text, action }: { text: string; action: FindPeopleProps['action'] }) {
  const { t } = useTranslation('messages');
  const me = useMe();
  const list = usePeople(text ? `/search/people?q=${encodeURIComponent(text)}` : `/users/${me?.username}/following`);
  return (
    <PeopleList list={list} empty={<p className="py-8 text-center text-sm text-muted">{t(text ? 'nobody' : 'typeName')}</p>}
      action={(person) => person.id !== me?.id && action(person)} />
  );
}
