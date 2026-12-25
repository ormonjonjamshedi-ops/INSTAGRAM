'use client';

// /live/<id>: смотрю чужой прямой эфир.
import { useParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ApiError } from '../../shared/api/client';
import { mainButton } from '../../shared/ui/button-style';
import { enterLive, useLive } from './api';
import { LivePage } from './host-page';
import { LiveFrame } from './live-frame';
import { watch, type RoomLine } from './room';

const TIME_LIMIT = 15_000; // столько ждём картинку

type State = 'connecting' | 'playing' | 'failed' | 'ended';

export function WatchPage() {
  const { t } = useTranslation('lives');
  const { id } = useParams<{ id: string }>();
  const { data: live, error } = useLive(id);
  const isMissing = error instanceof ApiError && error.status === 404;

  if (isMissing) return <LivePage title={t('title')}><p role="status" className="py-20 text-center text-xl font-semibold">{t('ended')}</p></LivePage>;
  if (error) return <LivePage title={t('title')}><p role="alert" className="py-20 text-center">{t('errors.failed')}</p></LivePage>;
  if (!live) return <LivePage title={t('title')}><p role="status" className="py-20 text-center text-muted">{t('connecting')}</p></LivePage>;
  if (live.isMine) return <LivePage title={t('title')}><p role="status" className="py-20 text-center">{t('own')}</p></LivePage>;
  return <LivePage title={live.author.username}><Screen id={id} label={t('of', { name: live.author.username })} /></LivePage>;
}

function Screen({ id, label }: { id: string; label: string }) {
  const { t } = useTranslation('lives');
  const [state, setState] = useState<State>('connecting');
  const [attempt, setAttempt] = useState(0);
  const video = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    let isGone = false;
    let line: RoomLine | undefined;
    const element = video.current!;

    /** Этот вход закончен: картинки больше не будет. */
    const stop = (last: State) => {
      if (isGone) return;
      isGone = true;
      line?.leave();
      setState(last);
    };
    const timer = setTimeout(() => stop('failed'), TIME_LIMIT);
    const onPlaying = () => clearTimeout(timer);
    element.addEventListener('playing', onPlaying);

    async function enter() {
      try {
        const entrance = await enterLive(id);
        if (isGone) return;
        const opened = await watch(entrance, element, () => stop('ended'));
        if (isGone) opened.leave();
        else line = opened;
      } catch (reason) {
        stop(reason instanceof ApiError && reason.status === 404 ? 'ended' : 'failed');
      }
    }
    void enter();

    return () => {
      isGone = true;
      clearTimeout(timer);
      element.removeEventListener('playing', onPlaying);
      line?.leave();
    };
  }, [id, attempt]);

  return (
    <LiveFrame label={label} videoRef={video} onPlaying={() => setState((old) => (old === 'connecting' ? 'playing' : old))}
      badge={state === 'playing' && t('live')}
      message={state !== 'playing' && (
        <>
          <p role={state === 'failed' ? 'alert' : 'status'}>{t({ connecting: 'connecting', ended: 'ended', failed: 'errors.failed' }[state])}</p>
          {state === 'failed' && (
            <button type="button" onClick={() => { setState('connecting'); setAttempt((count) => count + 1); }} className={mainButton}>{t('retry')}</button>
          )}
        </>
      )} />
  );
}
