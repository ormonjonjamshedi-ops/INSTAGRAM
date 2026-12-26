// Комментарии эфира, поле для своего и сердце.
import { Heart } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { mainButton } from '../../shared/ui/button-style';
import { sendComment, sendHeart } from './api';
import type { LiveComment } from './use-messages';

const MAX_TEXT = 200;
const HEART_PAUSE = 200; // сервер принимает 5 сердец в секунду

export function LiveChat({ id, comments }: { id: string; comments: LiveComment[] }) {
  const { t } = useTranslation('lives');
  const [text, setText] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [isFailed, setIsFailed] = useState(false);
  const list = useRef<HTMLUListElement>(null);
  const lastHeart = useRef(0);

  useEffect(() => {
    if (list.current) list.current.scrollTop = list.current.scrollHeight; // новый комментарий всегда виден
  }, [comments]);

  async function send(event: FormEvent) {
    event.preventDefault();
    const wanted = text.trim();
    if (!wanted || isSending) return;
    setIsSending(true);
    setIsFailed(false);
    try {
      await sendComment(id, wanted);
      setText('');
    } catch {
      setIsFailed(true); // текст остаётся в поле
    } finally {
      setIsSending(false);
    }
  }

  function love() {
    const now = Date.now();
    if (now - lastHeart.current < HEART_PAUSE) return;
    lastHeart.current = now;
    sendHeart(id).catch(() => {}); // одно потерянное сердце не стоит сообщения об ошибке
  }

  return (
    <section aria-label={t('chat.title')} className="mx-auto flex w-full max-w-[480px] flex-col gap-3">
      <ul ref={list} aria-live="polite" className="flex h-28 flex-col gap-1.5 overflow-y-auto text-sm">
        {comments.length === 0 && <li className="text-muted">{t('chat.empty')}</li>}
        {comments.map((comment) => (
          <li key={comment.id} className="wrap-anywhere"><b>{comment.author.username}</b> {comment.text}</li>
        ))}
      </ul>
      {isFailed && <p role="alert" className="text-sm">{t('chat.failed')}</p>}
      <form onSubmit={(event) => void send(event)} className="flex items-center gap-2">
        <input value={text} onChange={(event) => setText(event.target.value)} maxLength={MAX_TEXT} aria-label={t('chat.field')} placeholder={t('chat.field')}
          className="min-w-0 flex-1 rounded-lg border border-border bg-surface px-3 py-2 text-base outline-accent placeholder:text-sm" />
        <button type="submit" disabled={!text.trim() || isSending} className={mainButton}>{t('chat.send')}</button>
        <button type="button" onClick={love} aria-label={t('heart')} title={t('heart')} className="cursor-pointer p-1.5 active:scale-90">
          <Heart aria-hidden className="size-7" />
        </button>
      </form>
    </section>
  );
}
