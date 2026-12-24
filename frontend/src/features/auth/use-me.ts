// Who is using the site now?
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router';
import { api, ApiError } from '../../shared/api/client';

export type Me = { id: string; fullName: string; username: string; email: string; phone: string };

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

/** Sends the login or the registration form. After success the guard opens the right page. */
export function useEnter(path: '/auth/login' | '/auth/register') {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: object) => api<{ user: Me }>(path, { method: 'POST', body }),
    onSuccess: async ({ user }) => {
      await client.cancelQueries({ queryKey: ['me'] }); // an old answer must not replace the new one
      client.setQueryData(['me'], user);
    },
  });
}

export function useLogout() {
  const client = useQueryClient();
  const navigate = useNavigate();
  return useMutation({
    mutationFn: () => api('/auth/logout', { method: 'POST' }),
    onSuccess: async () => {
      await client.cancelQueries();
      client.removeQueries({ predicate: (query) => query.queryKey[0] !== 'me' }); // the next user must not see this data
      client.setQueryData(['me'], null);
      // At once (flushSync), before the guard sees a guest and remembers this page in ?next=
      await navigate('/login', { flushSync: true });
    },
  });
}
