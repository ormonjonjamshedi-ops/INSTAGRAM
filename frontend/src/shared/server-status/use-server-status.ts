import { useEffect, useState } from 'react';

export type ServerState = 'checking' | 'waking' | 'ok' | 'failed';

const WAKING_AFTER = 3000;
const FAILED_AFTER = 90_000;
const ATTEMPT_TIMEOUT = 10_000;
const PAUSE = 2000;

async function isHealthy(signal: AbortSignal): Promise<boolean> {
  try {
    const res = await fetch('/api/health', { signal });
    const body = (await res.json()) as { status?: string; database?: string };
    return res.status === 200 && body.status === 'ok' && body.database === 'ok';
  } catch {
    return false;
  }
}

/** Polls the API after the page opens: a free server needs about a minute to wake up. */
export function useServerStatus(): { state: ServerState; retry(): void } {
  const [state, setState] = useState<ServerState>('checking');
  const [round, setRound] = useState(0);

  useEffect(() => {
    let finished = false;
    let attempt = new AbortController();
    let next: ReturnType<typeof setTimeout> | undefined;
    let limit: ReturnType<typeof setTimeout> | undefined;
    const waking = setTimeout(() => setState('waking'), WAKING_AFTER);
    const stop = () => {
      finished = true;
      for (const timer of [waking, failed, next, limit]) clearTimeout(timer);
      attempt.abort();
    };
    const failed = setTimeout(() => {
      stop();
      setState('failed');
    }, FAILED_AFTER);

    const check = async () => {
      attempt = new AbortController();
      const current = attempt;
      limit = setTimeout(() => current.abort(), ATTEMPT_TIMEOUT);
      const healthy = await isHealthy(current.signal);
      clearTimeout(limit);
      if (finished) return;
      if (healthy) {
        stop();
        setState('ok');
      } else {
        next = setTimeout(() => void check(), PAUSE);
      }
    };
    void check();
    return stop;
  }, [round]);

  const retry = () => {
    setState('checking');
    setRound((r) => r + 1);
  };
  return { state, retry };
}
