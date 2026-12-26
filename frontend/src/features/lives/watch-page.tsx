'use client';

// /live/<id>: смотрю чужой прямой эфир.
import { useParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ApiError } from '../../shared/api/client';
import { mainButton } from '../../shared/ui/button-style';
import { enterLive, isMissing, useLive } from './api';
import { LivePage } from './host-page';
import { LiveChat } from './live-chat';
import { LiveFrame } from './live-frame';
import { watch, type LastWord, type RoomLine } from './room';
import { useMessages } from './use-messages';

const TIME_LIMIT = 15_000; // столько ждём картинку

type State = 'connecting' | 'playing' | 'ended' | 'elsewhere' | 'full' | 'unavailable' | 'timeout' | 'failed';
/** Каждому состоянию свой текст: чёрного экрана без объяснения не бывает (018-AC18). */
const texts = {
  connecting: 'connecting', ended: 'ended', elsewhere: 'elsewhere',
  full: 'errors.full', unavailable: 'errors.unavailable', timeout: 'errors.timeout', failed: 'errors.failed',
} as const;

const lastState: Record<LastWord, State> = { ended: 'ended', elsewhere: 'elsewhere', lost: 'failed' };

function stateOf(reason: unknown): State {
  if (isMissing(reason)) return 'ended';
  if (!(reason instanceof ApiError)) return 'failed';
  return reason.code === 'LIVE_FULL' ? 'full' : reason.code === 'LIVE_UNAVAILABLE' ? 'unavailable' : 'failed';
}

export function WatchPage() {
  const { t } = useTranslation('lives');
  const { id } = useParams<{ id: string }>();
  const { data: live, error } = useLive(id);

  if (isMissing(error)) return <LivePage title={t('title')}><p role="status" className="py-20 text-center text-xl font-semibold">{t('ended')}</p></LivePage>;
  if (error) return <LivePage title={t('title')}><p role="alert" className="py-20 text-center">{t('errors.failed')}</p></LivePage>;
  if (!live) return <LivePage title={t('title')}><p role="status" className="py-20 text-center text-muted">{t('connecting')}</p></LivePage>;
  if (live.isMine) return <LivePage title={t('title')}><p role="status" className="py-20 text-center">{t('own')}</p></LivePage>;
  return <LivePage title={live.author.username}><Screen key={id} id={id} label={t('of', { name: live.author.username })} /></LivePage>;
}

function Screen({ id, label }: { id: string; label: string }) {
  const { t } = useTranslation('lives');
  const { comments, hearts, add, removeHeart } = useMessages();
  const [state, setState] = useState<State>('connecting');
  const [attempt, setAttempt] = useState(0);
  const [viewers, setViewers] = useState(0);
  const [isSilent, setIsSilent] = useState(false);
  const video = useRef<HTMLVideoElement>(null);
  const line = useRef<RoomLine | null>(null);

  useEffect(() => {
    let isGone = false;
    let mine: RoomLine | undefined;
    const element = video.current!;

    /** Этот вход закончен: картинки больше не будет. */
    const stop = (last: State) => {
      if (isGone) return;
      isGone = true;
      mine?.leave();
      setState(last);
    };
    const timer = setTimeout(() => stop('timeout'), TIME_LIMIT);
    const onPlaying = () => clearTimeout(timer);
    element.addEventListener('playing', onPlaying);

    async function enter() {
      try {
        const entrance = await enterLive(id);
        if (isGone) return;
        const opened = await watch(entrance, element, {
          onClose: (why) => stop(lastState[why]), onViewers: setViewers, onMessage: add, onSound: setIsSilent,
        });
        if (isGone) return opened.leave();
        mine = opened;
        line.current = opened;
      } catch (reason) {
        stop(stateOf(reason));
      }
    }
    void enter();

    return () => {
      isGone = true;
      clearTimeout(timer);
      element.removeEventListener('playing', onPlaying);
      mine?.leave();
    };
  }, [id, attempt, add]);

  const isPlaying = state === 'playing';
  const canRetry = !['connecting', 'playing', 'ended'].includes(state);
  return (
    <>
      <LiveFrame label={label} videoRef={video} viewers={isPlaying ? viewers : undefined} hearts={hearts} onHeartGone={removeHeart}
        onPlaying={() => setState((old) => (old === 'connecting' ? 'playing' : old))}
        message={state !== 'playing' && (
          <>
            <p role={canRetry ? 'alert' : 'status'}>{t(texts[state])}</p>
            {canRetry && <button type="button" onClick={() => { setState('connecting'); setAttempt((count) => count + 1); }} className={mainButton}>{t('retry')}</button>}
          </>
        )}>
        {isPlaying && isSilent && (
          <button type="button" onClick={() => line.current?.turnSoundOn()} className={`absolute bottom-4 ${mainButton}`}>{t('sound')}</button>
        )}
      </LiveFrame>
      {isPlaying && <LiveChat id={id} comments={comments} />}
    </>
  );
}
