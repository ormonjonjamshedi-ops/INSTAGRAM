'use client';

// /live: мой прямой эфир. Сначала вижу себя один, после «Сар кардан» меня видят другие.
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ApiError } from '../../shared/api/client';
import { mainButton, quietButton } from '../../shared/ui/button-style';
import { askLive, endLive, isMissing, livePath, startLive } from './api';
import { LiveChat } from './live-chat';
import { LiveFrame } from './live-frame';
import { goOnAir, type LastWord, type RoomLine } from './room';
import { useCamera } from './use-camera';
import { useMessages } from './use-messages';

/** Так часто спрашиваем сервер о своём эфире: бесплатный Render засыпает без запросов, а с ним и проверка прав. */
const KEEP_AWAKE = 60_000;

type State = 'ready' | 'starting' | 'live' | 'ending' | 'ended';
type Problem = 'failed' | 'already' | 'endFailed' | 'unavailable' | 'lost';

export function HostPage() {
  const { t } = useTranslation('lives');
  const { stream, problem, retry, turnOff } = useCamera();
  const { comments, hearts, add, removeHeart, clear } = useMessages();
  const [state, setState] = useState<State>('ready');
  const [error, setError] = useState<Problem | null>(null);
  const [liveId, setLiveId] = useState<string | null>(null); // мой эфир, а после ответа ALREADY_LIVE мой старый эфир
  const [viewers, setViewers] = useState(0);
  const video = useRef<HTMLVideoElement>(null);
  const line = useRef<RoomLine | null>(null);
  const onAir = useRef<string | null>(null); // эфир, который надо закончить, если человек уйдёт со страницы
  const isGone = useRef(false);

  useEffect(() => {
    if (video.current) video.current.srcObject = stream;
  }, [stream]);

  useEffect(() => {
    isGone.current = false;
    return () => {
      isGone.current = true;
      line.current?.leave();
      if (onAir.current) void endLive(onAir.current).catch(() => {});
    };
  }, []);

  const finish = useCallback((why: LastWord = 'ended') => {
    line.current?.leave();
    line.current = null;
    // Связь пропала: сервер об этом ещё не знает. Иначе новый эфир пришлось бы ждать 30 секунд.
    if (why !== 'ended' && onAir.current) void endLive(onAir.current).catch(() => {});
    onAir.current = null;
    turnOff();
    setError(why === 'ended' ? null : 'lost');
    setState('ended');
  }, [turnOff]);

  const isOnAir = state === 'live' || state === 'ending';
  useEffect(() => {
    if (!isOnAir || !liveId) return;
    const timer = setInterval(() => {
      askLive(liveId).catch((reason: unknown) => {
        if (isMissing(reason)) finish(); // сервер перезапустился, эфира больше нет
      });
    }, KEEP_AWAKE);
    return () => clearInterval(timer);
  }, [isOnAir, liveId, finish]);

  async function start() {
    if (!stream) return;
    setError(null);
    setState('starting');
    clear();
    let id: string | undefined;
    try {
      const { live, ...entrance } = await startLive();
      id = live.id;
      if (isGone.current) return void endLive(id).catch(() => {}); // человек ушёл, пока сервер отвечал
      onAir.current = id;
      const opened = await goOnAir(entrance, stream, { onClose: finish, onViewers: setViewers, onMessage: add });
      if (isGone.current) return opened.leave();
      line.current = opened;
      setLiveId(id);
      setState('live');
    } catch (reason) {
      if (id) void endLive(id).catch(() => {}); // эфир создан, но видео не пошло
      onAir.current = null;
      const code = reason instanceof ApiError ? reason.code : '';
      setLiveId(code === 'ALREADY_LIVE' ? (reason as ApiError).fields.id ?? null : null);
      setError(code === 'ALREADY_LIVE' ? 'already' : code === 'LIVE_UNAVAILABLE' ? 'unavailable' : 'failed');
      setState('ready');
    }
  }

  async function end() {
    if (!liveId) return;
    setError(null);
    setState('ending');
    try {
      await endLive(liveId);
      finish();
    } catch {
      setError('endFailed');
      setState('live');
    }
  }

  async function endOld() {
    if (!liveId) return;
    try {
      await endLive(liveId);
      setError(null);
    } catch {
      setError('endFailed');
    }
  }

  if (state === 'ended') {
    return (
      <LivePage title={t('title')}>
        <p role="status" className="py-20 text-center text-xl font-semibold">{t(error ? `errors.${error}` : 'ended')}</p>
        <button type="button" className={`mx-auto ${mainButton}`} onClick={() => { setError(null); setLiveId(null); setState('ready'); retry(); }}>{t('again')}</button>
      </LivePage>
    );
  }

  return (
    <LivePage title={t('title')}>
      <LiveFrame label={t('me')} videoRef={video} isMine viewers={isOnAir ? viewers : undefined} hearts={hearts} onHeartGone={removeHeart}
        message={problem ? (
          <>
            <p role="alert">{t(`camera.${problem}`)}</p>
            <button type="button" onClick={retry} className={mainButton}>{t('retry')}</button>
          </>
        ) : !stream && <p role="status">{t('camera.asking')}</p>} />

      {error && (
        <div role="alert" className="flex flex-wrap items-center justify-center gap-3 text-center text-sm">
          {t(`errors.${error}`)}
          {error === 'already' && <button type="button" onClick={() => void endOld()} className={quietButton}>{t('endOld')}</button>}
        </div>
      )}
      {isOnAir ? (
        <>
          <button type="button" disabled={state === 'ending'} onClick={() => void end()} className={`mx-auto ${mainButton}`}>{t('end')}</button>
          <LiveChat id={liveId!} comments={comments} />
          <p className="text-center text-xs wrap-anywhere text-muted">{t('link')} {window.location.origin}{livePath(liveId!)}</p>
        </>
      ) : (
        <button type="button" disabled={!stream || state === 'starting'} onClick={() => void start()} className={`mx-auto ${mainButton}`}>
          {state === 'starting' ? t('starting') : t('start')}
        </button>
      )}
    </LivePage>
  );
}

export function LivePage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-bold wrap-anywhere">{title}</h1>
      {children}
    </div>
  );
}
