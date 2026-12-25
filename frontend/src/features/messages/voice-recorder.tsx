// Stands in the place of the text field while a voice is being recorded, heard and sent.
import { Square, X } from 'lucide-react';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api, ApiError } from '../../shared/api/client';
import type { Content } from './api';
import { clockOf } from './time';
import type { useRecorder, Voice } from './use-recorder';
import { VoicePlayer } from './voice-player';

type VoiceRecorderProps = { recorder: ReturnType<typeof useRecorder>; onReady: (content: Content) => void };
const round = 'cursor-pointer rounded-full p-1.5 hover:bg-surface';

export function VoiceRecorder({ recorder: { state, stop, cancel }, onReady }: VoiceRecorderProps) {
  const { t } = useTranslation('messages');
  const isCancelled = useRef(false); // the voice can be on its way to the server already

  function forget() {
    isCancelled.current = true;
    cancel();
  }

  return (
    <div className="flex min-h-11 items-center gap-3 rounded-3xl border border-border px-3 py-1.5">
      <button type="button" aria-label={t('cancelVoice')} title={t('cancelVoice')} onClick={forget} className={round}>
        <X aria-hidden className="size-5" />
      </button>
      {state.step === 'asking' && <p role="status" className="text-sm text-muted">{t('askingMicrophone')}</p>}
      {state.step === 'recording' && (
        <>
          <span className="size-2.5 animate-pulse rounded-full bg-accent" />
          <span className="sr-only">{t('recording')}</span>
          <span className="text-sm tabular-nums">{clockOf(state.seconds)}</span>
          <span className="flex-1">{state.level !== null && <Loudness level={state.level} />}</span>
          <button type="button" aria-label={t('stop')} title={t('stop')} onClick={stop} className={round}>
            <Square aria-hidden className="size-5 fill-current" />
          </button>
        </>
      )}
      {state.step === 'done' && <Ready voice={state.voice} onReady={(content) => !isCancelled.current && onReady(content)} />}
    </div>
  );
}

/** Grows when I speak, so I see that the microphone works. */
function Loudness({ level }: { level: number }) {
  const { t } = useTranslation('messages');
  const percent = Math.min(100, Math.round(Math.sqrt(level) * 100)); // the square root makes a quiet voice seen too
  return (
    <span role="meter" aria-label={t('loudness')} aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}
      className="block h-1.5 max-w-40 overflow-hidden rounded-full bg-surface">
      <span className="block h-full rounded-full bg-accent transition-[width] duration-200" style={{ width: `${percent}%` }} />
    </span>
  );
}

/** The voice is recorded: hear it, then send it. */
function Ready({ voice, onReady }: { voice: Voice; onReady: (content: Content) => void }) {
  const { t } = useTranslation('messages');
  const [step, setStep] = useState<'ready' | 'sending' | 'failed' | 'refused'>('ready');

  async function send() {
    setStep('sending');
    try {
      const { media } = await api<{ media: { id: string; url: string } }>('/media/voice', { method: 'POST', body: voice.file });
      onReady({ kind: 'FILE', text: null, post: null, story: null, file: { ...media, kind: 'AUDIO', width: 0, height: 0, durationSec: voice.seconds } });
    } catch (error) {
      // The voice itself is not good, so sending it again does not help.
      const isBad = error instanceof ApiError && [400, 413, 415].includes(error.status);
      setStep(isBad ? 'refused' : 'failed');
    }
  }

  return (
    <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3">
      <VoicePlayer url={voice.url} seconds={voice.seconds} />
      <button type="button" disabled={voice.isSilent || step === 'sending' || step === 'refused'} onClick={() => void send()}
        className="ml-auto cursor-pointer py-1.5 text-sm font-semibold text-accent hover:opacity-70 disabled:cursor-not-allowed disabled:text-muted">
        {t(step === 'sending' ? 'sending' : 'send')}
      </button>
      {voice.isSilent && <p role="alert" className="w-full text-xs">{t('voiceSilent')}</p>}
      {(step === 'failed' || step === 'refused') && <p role="alert" className="w-full text-xs">{t(step === 'failed' ? 'voiceFailed' : 'voiceRefused')}</p>}
    </div>
  );
}
