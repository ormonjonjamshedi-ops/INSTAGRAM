// "Is writing…" under the messages. In a group it has the names.
import { useTranslation } from 'react-i18next';
import { useMembers } from './groups-api';
import { useWriters } from './typing';

type TypingLineProps = { conversationId: string; isGroup: boolean };

export function TypingLine({ conversationId, isGroup }: TypingLineProps) {
  const writers = useWriters(conversationId);
  return (
    // The box is always here: a screen reader hears only what changes inside of it.
    <p role="status" className="truncate pl-9 text-xs text-muted">
      {writers.length > 0 && <span className="block pt-2">{isGroup ? <Names conversationId={conversationId} writers={writers} /> : <Text />}</span>}
    </p>
  );
}

function Text() {
  const { t } = useTranslation('messages');
  return t('typing.one');
}

/** The signal has only ids, so the names come from the list of members. */
function Names({ conversationId, writers }: { conversationId: string; writers: string[] }) {
  const { t } = useTranslation('messages');
  const { data: members = [] } = useMembers(conversationId);
  const names = members.filter((member) => writers.includes(member.id)).map((member) => member.fullName);
  if (names.length === 0) return null;
  return t(names.length === 1 ? 'typing.named' : 'typing.many', { names: names.join(', ') });
}
