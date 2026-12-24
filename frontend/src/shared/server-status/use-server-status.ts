// Asks the server "do you work?" until it says yes.
// The free server falls asleep and needs about a minute to wake up.
import { useEffect, useState } from 'react';

export type ServerState = 'checking' | 'waking' | 'ok' | 'failed';

const SHOW_WAKING_AFTER = 3_000; // 3 seconds
const GIVE_UP_AFTER = 90_000; // 90 seconds
const ONE_TRY_LIMIT = 10_000; // 10 seconds
const PAUSE_BETWEEN_TRIES = 2_000; // 2 seconds

export function useServerStatus(): { state: ServerState; retry(): void } {
  const [state, setState] = useState<ServerState>('checking');
  const [round, setRound] = useState(1); // a new number starts the effect again

  useEffect(() => {
    let isFinished = false;
    const wakingTimer = setTimeout(() => setState('waking'), SHOW_WAKING_AFTER);
    const failedTimer = setTimeout(() => finish('failed'), GIVE_UP_AFTER);

    function stop() {
      isFinished = true;
      clearTimeout(wakingTimer);
      clearTimeout(failedTimer);
    }

    function finish(result: ServerState) {
      stop();
      setState(result);
    }

    async function askUntilReady() {
      while (!isFinished) {
        const isReady = await askServer();
        if (isReady && !isFinished) finish('ok');
        else await pause(PAUSE_BETWEEN_TRIES);
      }
    }

    void askUntilReady();
    return stop; // React calls it when the page closes
  }, [round]);

  function retry() {
    setState('checking');
    setRound(round + 1);
  }

  return { state, retry };
}

/** One question to the server. Any problem means "not ready". */
async function askServer(): Promise<boolean> {
  try {
    const response = await fetch('/api/health', { signal: AbortSignal.timeout(ONE_TRY_LIMIT) });
    const answer = (await response.json()) as { status?: string; database?: string };
    return response.ok && answer.status === 'ok' && answer.database === 'ok';
  } catch {
    return false;
  }
}

function pause(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}
