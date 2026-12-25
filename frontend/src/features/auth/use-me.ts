// Who is using the site now?
import { useCallback } from 'react';
import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { api, ApiError } from '../../shared/api/client';
import { endSession } from '../../shared/api/query-client';

export type Me = {
  id: string; fullName: string; username: string; email: string; phone: string;
  bio: string;
  birthDate: string | null; // 2000-12-31
  phoneVisible: boolean;
  avatarUrl: string | null;
  isAdmin: boolean; // only shows the link to the reports, the server checks the right itself
};

/** undefined = we do not know yet, null = a guest. */
export function useMe(): Me | null | undefined {
  const { data } = useQuery({
    queryKey: ['me'],
    queryFn: askMe,
    retry: true, // the server may be waking up: ask until it answers
    retryDelay: 2_000,
  });
  return data;
}

async function askMe(): Promise<Me | null> {
  try {
    const { user } = await api<{ user: Me }>('/me');
    return user;
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return null;
    throw error;
  }
}

/** Puts new data of the user everywhere on the screen. Call it with the answer of the server. */
export function useShowMe() {
  const client = useQueryClient();
  return useCallback(async (user: Me) => {
    await client.cancelQueries({ queryKey: ['me'] }); // an old answer must not replace the new one
    client.setQueryData(['me'], user);
    // Forget the old profiles. If one is open now, it stays on the screen and is asked again.
    client.removeQueries({ queryKey: ['user'], type: 'inactive' });
    void client.invalidateQueries({ queryKey: ['user'] });
  }, [client]);
}

/** Sends the login or the registration form. After success the guard opens the right page. */
export function useEnter(path: '/auth/login' | '/auth/register') {
  const client = useQueryClient();
  const showMe = useShowMe();
  return useMutation({
    mutationFn: (body: object) => api<{ user: Me }>(path, { method: 'POST', body }),
    onSuccess: async ({ user }) => {
      client.setQueryData(REGISTERED, path === '/auth/register');
      await showMe(user);
    },
  });
}

const REGISTERED = ['me', 'registered'];

/** true = the account is new, the first steps are not open yet. */
export function hasRegistered(client: QueryClient): boolean {
  return client.getQueryData(REGISTERED) === true;
}

export function forgetRegistration(client: QueryClient): void {
  client.setQueryData(REGISTERED, false);
}

const LOGGED_OUT = ['me', 'logged-out'];

/** true = the person pressed "Log out". false = a guest, or the session has ended. */
export function hasLoggedOut(client: QueryClient): boolean {
  return client.getQueryData(LOGGED_OUT) === true;
}

export function forgetLogout(client: QueryClient): void {
  client.setQueryData(LOGGED_OUT, false);
}

/** Leaves the site. After it the guard sees a guest and opens the login page. */
function useLeave<T>(ask: (values: T) => Promise<void>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ask,
    onSuccess: async () => {
      await client.cancelQueries();
      client.setQueryData(LOGGED_OUT, true);
      endSession(client);
    },
  });
}

export const useLogout = () => useLeave(() => api('/auth/logout', { method: 'POST' }));

export const useDeleteAccount = () => useLeave((body: object) => api('/me', { method: 'DELETE', body }));
