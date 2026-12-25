// Keeps the answers of the server, so that pages do not ask for the same thing twice.
import { MutationCache, QueryCache, QueryClient, type Query } from '@tanstack/react-query';
import { ApiError } from './client';

/** The session has ended: forget the user and his data, and the site opens the login page. The next user must not see it. */
export function endSession(client: QueryClient): void {
  client.removeQueries({ predicate: (query) => query.queryKey[0] !== 'me' });
  client.setQueryData(['me'], null);
}

/** Something changed almost everywhere. Only my own account stays, the rest is asked again. */
export async function refreshAll(client: QueryClient): Promise<void> {
  const isOld = (query: Query) => query.queryKey[0] !== 'me';
  client.removeQueries({ predicate: isOld, type: 'inactive' });
  await client.invalidateQueries({ predicate: isOld });
}

export function createQueryClient(): QueryClient {
  function forgetUser(error: Error) {
    if (error instanceof ApiError && error.code === 'UNAUTHENTICATED') endSession(client);
  }

  const client: QueryClient = new QueryClient({
    // Without network a form must fail at once and show an error, not wait silently for the network.
    defaultOptions: { mutations: { networkMode: 'always' } },
    queryCache: new QueryCache({ onError: forgetUser }),
    mutationCache: new MutationCache({ onError: forgetUser }),
  });
  return client;
}
