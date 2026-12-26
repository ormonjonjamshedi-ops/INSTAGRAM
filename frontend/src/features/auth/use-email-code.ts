// The code from the email: ask for it, check it, count the seconds to the next one.
import { useEffect, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { api, ApiError } from '../../shared/api/client';

/** Does the registration need a code? undefined = we do not know yet. */
export function useNeedsCode(): boolean | undefined {
  const { data } = useQuery({
    queryKey: ['register-options'],
    queryFn: askOptions,
    staleTime: Infinity, // the form must not change while the person is typing
    retry: true, // the server may be waking up: ask until it answers
    retryDelay: 2_000,
  });
  return data;
}

async function askOptions(): Promise<boolean> {
  try {
    return (await api<{ emailCode: boolean }>('/auth/options')).emailCode;
  } catch (error) {
    // The site can be newer than the server for some minutes. The old server knows no codes.
    if (error instanceof ApiError && error.status === 404) return false;
    throw error;
  }
}

/** Where the codes live: of the registration or of the forgotten password. */
export type CodePath = '/auth/email-code' | '/auth/reset';

/** Asks for a letter. The answer is the number of seconds to wait before the next one. */
export function useSendCode(path: CodePath) {
  const { i18n } = useTranslation();
  return useMutation({
    mutationFn: async (email: string) => {
      try {
        return (await api<{ waitSec: number }>(path, { method: 'POST', body: { email, language: i18n.language } })).waitSec;
      } catch (error) {
        // A letter went out a moment ago, so its code still waits for the person.
        if (error instanceof ApiError && error.code === 'TOO_SOON') return Number(error.fields.waitSec);
        throw error;
      }
    },
  });
}

export const useCheckCode = (path: CodePath) =>
  useMutation({ mutationFn: (body: { email: string; code: string }) => api(`${path}/check`, { method: 'POST', body }) });

/** Counts down to zero. Call `start` with a new number to begin again. */
export function useCountdown(seconds: number): [left: number, start: (seconds: number) => void] {
  const [end, setEnd] = useState(() => Date.now() + seconds * 1000);
  const [now, setNow] = useState(() => Date.now());
  const left = Math.max(0, Math.ceil((end - now) / 1000));
  const isOver = left === 0;

  useEffect(() => {
    if (isOver) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [isOver]);

  return [left, (next) => {
    setNow(Date.now());
    setEnd(Date.now() + next * 1000);
  }];
}
