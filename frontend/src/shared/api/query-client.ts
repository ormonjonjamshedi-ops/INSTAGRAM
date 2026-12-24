// Keeps the answers of the server, so that pages do not ask for the same thing twice.
import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query';
import { ApiError } from './client';

export function createQueryClient(): QueryClient {
  // The session has ended: forget the user, and the site opens the login page.
  function forgetUser(error: Error) {
    if (error instanceof ApiError && error.code === 'UNAUTHENTICATED') client.setQueryData(['me'], null);
  }

  const client: QueryClient = new QueryClient({
    // Without network a form must fail at once and show an error, not wait silently for the network.
    defaultOptions: { mutations: { networkMode: 'always' } },
    queryCache: new QueryCache({ onError: forgetUser }),
    mutationCache: new MutationCache({ onError: forgetUser }),
  });
  return client;
}
