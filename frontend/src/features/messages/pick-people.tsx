// Finding and marking several people. The marked ones stand on top, so they stay on the screen after another search.
import { X } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Card } from '../follow/api';
import { FindPeople } from './find-people';

type PickPeopleProps = {
  chosen: Card[];
  onChange: (people: Card[]) => void;
  max: number;
  members?: string[]; // the ids of people who are in the group already
};

export function PickPeople({ chosen, onChange, max, members = [] }: PickPeopleProps) {
  const { t } = useTranslation('messages');
  const [text, setText] = useState('');
  const isChosen = (person: Card) => chosen.some(({ id }) => id === person.id);
  const remove = (person: Card) => onChange(chosen.filter(({ id }) => id !== person.id));
  return (
    <>
      {chosen.length > 0 && (
        <ul className="flex max-h-24 flex-wrap gap-2 overflow-y-auto border-b border-border px-4 py-2">
          {chosen.map((person) => (
            <li key={person.id} className="flex max-w-full items-center gap-1 rounded-full bg-surface py-1 pr-1 pl-3 text-sm">
              <span className="truncate">{person.username}</span>
              <button type="button" aria-label={t('group.unpick', { name: person.username })} onClick={() => remove(person)} className="cursor-pointer rounded-full p-1 hover:opacity-70">
                <X aria-hidden className="size-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <FindPeople text={text} onText={setText} action={(person) => (members.includes(person.id)
        ? <span className="text-xs text-muted">{t('group.isMember')}</span>
        : (
          <input type="checkbox" checked={isChosen(person)} disabled={!isChosen(person) && chosen.length >= max} aria-label={t('share.pick', { name: person.username })}
            onChange={() => (isChosen(person) ? remove(person) : onChange([...chosen, person]))}
            className="size-5 cursor-pointer accent-accent disabled:cursor-not-allowed" />
        ))} />
      {chosen.length >= max && <p role="status" className="px-4 pt-2 text-center text-xs text-muted">{t('group.errors.full')}</p>}
    </>
  );
}
