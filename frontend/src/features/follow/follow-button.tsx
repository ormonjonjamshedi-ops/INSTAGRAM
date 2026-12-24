// Кнопка подписки. Вид зависит от того, что сервер знает о нас двоих.
import { useTranslation } from 'react-i18next';
import { mainButton, quietButton } from '../../shared/ui/button-style';
import { useFollow, type Person } from './api';

export function FollowButton({ person }: { person: Pick<Person, 'id' | 'username' | 'followState'> }) {
  const { t } = useTranslation('follow');
  const { mutate, isPending, isError } = useFollow(person);
  const text = t(`state.${person.followState}`);
  return (
    <div className="shrink-0">
      {/* Пока сервер не ответил, кнопка выключена. При ошибке остаётся прежний вид. */}
      <button type="button" disabled={isPending} aria-label={`${text}: ${person.username}`} onClick={() => mutate()}
        className={person.followState === 'none' ? mainButton : quietButton}>
        {text}
      </button>
      {isError && <ActionError />}
    </div>
  );
}

export function ActionError() {
  const { t } = useTranslation('follow');
  return <p role="alert" className="mt-1 text-xs text-muted">{t('actionFailed')}</p>;
}
