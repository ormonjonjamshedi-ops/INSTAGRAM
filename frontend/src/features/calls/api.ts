// Calls: the requests to the server. The live connection tells us when to ask again.
import { useQuery, type QueryClient } from '@tanstack/react-query';
import { api } from '../../shared/api/client';
import type { Card } from '../follow/api';

export type CallKind = 'VOICE' | 'VIDEO';
export type Call = {
  id: string;
  conversationId: string;
  kind: CallKind;
  title: string; // the name of the group or of the other person
  photoUrl: string | null;
  isGroup: boolean;
  isRinging: boolean; // show me the window "somebody is calling"
  isIn: boolean; // I am in it, maybe in another tab
  isAnswered: boolean;
  startedAt: string;
  people: (Card & { identity: string })[]; // identity: the name of this person in LiveKit
};
/** What LiveKit needs to let me in. */
export type Entrance = { call: Call; url: string; token: string };
type Calls = { enabled: boolean; items: Call[] };

const key = ['calls'];

/** The calls I may see. `enabled: false`: the server has no keys of LiveKit, or it is an older one. */
export function useCalls(): Calls {
  const { data } = useQuery({
    queryKey: key,
    queryFn: () => api<Calls>('/calls'),
    refetchInterval: ({ state }) => (state.data?.items.length ? 5_000 : false), // the ringing ends without a signal
    retry: false,
  });
  return data ?? { enabled: false, items: [] };
}

export const startCall = (conversationId: string, kind: CallKind) =>
  api<Entrance>(`/conversations/${conversationId}/call`, { method: 'POST', body: { kind } });
export const joinCall = (id: string) => api<Entrance>(`/calls/${id}/join`, { method: 'POST' });
export const declineCall = (id: string) => api(`/calls/${id}/decline`, { method: 'POST' });
export const leaveCall = (id: string) => api(`/calls/${id}/me`, { method: 'DELETE' });

export const refreshCalls = (client: QueryClient) => client.invalidateQueries({ queryKey: key });

/** Puts the call I have entered into the list at once. An answer that is on its way does not know about me yet. */
export async function rememberCall(client: QueryClient, call: Call) {
  await client.cancelQueries({ queryKey: key });
  client.setQueryData<Calls>(key, (old) => ({ enabled: true, items: [...(old?.items ?? []).filter((one) => one.id !== call.id), call] }));
}
