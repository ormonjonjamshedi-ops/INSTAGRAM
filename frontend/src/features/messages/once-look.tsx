// A photo or a video that can be opened only once. The message never has its picture, only a button or a state.
import { CircleAlert, Eye, LoaderCircle, X } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ApiError } from '../../shared/api/client';
import { mainButton } from '../../shared/ui/button-style';
import { FullDialog } from '../../shared/ui/full-dialog';
import { changeMessages, openOnce, refreshConversation, type Message, type OnceState } from './api';
import { textStyle } from './bubble-style';

const useOnceName = (kind: OnceState['kind']) => useTranslation('messages').t(kind === 'VIDEO' ? 'once.video' : 'once.photo');

/** The name with the sign "1". It also stands in my message that is still on its way. */
export function OnceName({ kind }: { kind: OnceState['kind'] }) {
  const name = useOnceName(kind);
  return (
    <span className="flex items-center gap-2">
      <span aria-hidden className="flex size-5 shrink-0 items-center justify-center rounded-full border border-dashed border-current text-xs font-bold">1</span>
      {name}
    </span>
  );
}

type OnceMessageProps = { conversationId: string; message: Message; once: OnceState; isGroup: boolean };

export function OnceMessage({ conversationId, message: { id, isMine }, once, isGroup }: OnceMessageProps) {
  const { t } = useTranslation('messages');
  const name = useOnceName(once.kind);
  const client = useQueryClient();
  const [isOpen, setIsOpen] = useState(false);
  // One number for all tries to open. It lives only here: a new page gets another one, and the server refuses it.
  const [openId] = useState(() => crypto.randomUUID());
  // The answer was lost, but the server could have counted it. Then the button must stay.
  const [isTrying, setIsTrying] = useState(false);

  function finish() {
    setIsTrying(false);
    void changeMessages(client, conversationId, (messages) =>
      messages.map((message) => (message.id === id ? { ...message, once: { ...once, isOpened: true } } : message)));
  }
  function close() {
    setIsOpen(false);
    refreshConversation(client, conversationId);
  }

  if (isMine) {
    const seen = isGroup ? t('once.seenBy', { number: once.viewCount }) : t('once.seen');
    return (
      <div className={textStyle(true)}>
        <OnceName kind={once.kind} />
        <span className="block pt-0.5 text-xs">{once.viewCount > 0 ? seen : t('once.sent')}</span>
      </div>
    );
  }
  return (
    <>
      {once.isOpened && !isTrying
        ? <p className={`text-muted italic ${textStyle(false)}`}>{t('once.seen')}</p>
        : (
          <button type="button" aria-haspopup="dialog" aria-label={t('once.open', { name })} className={`cursor-pointer text-left hover:opacity-80 ${textStyle(false)}`}
            onClick={() => {
              setIsTrying(true);
              setIsOpen(true);
            }}>
            <OnceName kind={once.kind} />
            <span className="flex items-center gap-1.5 pt-1 font-semibold text-accent"><Eye aria-hidden className="size-4" />{t('once.look')}</span>
          </button>
        )}
      {isOpen && <OnceViewer id={id} openId={openId} kind={once.kind} onUsed={finish} onClose={close} />}
    </>
  );
}

type OnceViewerProps = { id: string; openId: string; kind: OnceState['kind']; onUsed: () => void; onClose: () => void };

/** The file over the whole page. After closing nothing of it stays in the page. */
function OnceViewer({ id, openId, kind, onUsed, onClose }: OnceViewerProps) {
  const { t } = useTranslation('messages');
  const [url, setUrl] = useState('');
  const [problem, setProblem] = useState<'used' | 'noAnswer' | null>(null);
  const [turn, setTurn] = useState(0); // a new number = one more try
  const used = useRef(onUsed);
  useEffect(() => {
    used.current = onUsed;
  });

  useEffect(() => {
    const stop = new AbortController();
    let address = '';
    openOnce(id, openId, stop.signal).then((file) => {
      if (stop.signal.aborted) return;
      address = URL.createObjectURL(file);
      setUrl(address);
      used.current();
    }).catch((error: unknown) => {
      if (stop.signal.aborted) return;
      const isUsed = error instanceof ApiError && [404, 410].includes(error.status);
      setProblem(isUsed ? 'used' : 'noAnswer');
      if (isUsed) used.current();
    });
    return () => {
      stop.abort();
      if (address) URL.revokeObjectURL(address);
    };
  }, [id, openId, turn]);

  return (
    <FullDialog label={useOnceName(kind)} onClose={onClose}>
      {/* The presses here are not presses on the message. A menu of the browser would offer to save the picture. */}
      <div className="always-dark relative flex size-full items-center justify-center bg-bg text-sm text-text"
        onPointerDown={(event) => event.stopPropagation()} onContextMenu={(event) => event.preventDefault()}>
        {!url && !problem && <p role="status" className="flex items-center gap-3 text-muted"><LoaderCircle aria-hidden className="size-6 animate-spin" />{t('once.loading')}</p>}
        {problem && (
          <div role="alert" className="flex flex-col items-center gap-4 p-4 text-center">
            <CircleAlert aria-hidden className="size-6" />
            {t(problem === 'used' ? 'once.used' : 'failed.noAnswer')}
            {problem === 'noAnswer' && (
              <button type="button" className={mainButton} onClick={() => {
                setProblem(null);
                setTurn(turn + 1);
              }}>
                {t('retry')}
              </button>
            )}
          </div>
        )}
        {url && kind === 'IMAGE' && <img src={url} alt={t('photo')} draggable={false} className="max-h-full max-w-full object-contain" />}
        {url && kind === 'VIDEO' && <video src={url} aria-label={t('video')} controls controlsList="nodownload" disablePictureInPicture autoPlay playsInline className="max-h-full max-w-full" />}
        {url && <p className="on-video absolute inset-x-14 top-5 text-center text-xs">{t('once.warning')}</p>}
        <button type="button" aria-label={t('close')} title={t('close')} onClick={onClose} className="on-video absolute top-3 right-3 cursor-pointer rounded-full p-2 hover:opacity-70">
          <X aria-hidden className="size-6" />
        </button>
      </div>
    </FullDialog>
  );
}
