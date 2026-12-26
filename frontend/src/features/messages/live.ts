'use client';

// The live connection of the site (docs/adr/0005). It brings only "something has changed"
// and "this person is writing", then we ask the server with usual requests. If the connection breaks, it comes back by itself.
import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { api, ApiError } from '../../shared/api/client';
import { endSession } from '../../shared/api/query-client';
import { refreshCalls } from '../calls/api';
import { refreshConversation } from './api';
import { forgetWriters, showWriter } from './typing';

const FIRST_WAIT = 1_000;
const LONGEST_WAIT = 30_000;

/** It has nothing to show. It stands in the layout, so the connection lives while the person is on the site. */
export function LiveConnection() {
  const client = useQueryClient();
  useEffect(() => keepConnected(client), [client]);
  return null;
}

/** Returns the function that ends it. */
function keepConnected(client: QueryClient): () => void {
  let socket: WebSocket | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined; // it runs while we wait for the next try
  let wait = FIRST_WAIT;
  let isOver = false;

  async function connect() {
    timer = undefined;
    try {
      const { ticket } = await api<{ ticket: string }>('/live/ticket', { method: 'POST' });
      if (!isOver) open(ticket);
    } catch (error) {
      if (isOver) return;
      // The session has ended: the site opens the login page.
      if (error instanceof ApiError && error.status === 401) endSession(client);
      else tryLater();
    }
  }

  function open(ticket: string) {
    socket = new WebSocket(liveAddress());
    socket.onopen = () => socket?.send(ticket); // not in the address: addresses are kept in logs
    socket.onmessage = ({ data }) => {
      const message = JSON.parse(data as string) as { type: string; conversationId?: string; userId?: string };
      if (message.type === 'ready') {
        wait = FIRST_WAIT;
        refreshAll(client); // something could come while there was no connection
      }
      const { type, conversationId, userId } = message;
      if (type === 'typing' && conversationId && userId) showWriter(client, conversationId, userId);
      if (type === 'changed' && conversationId) {
        forgetWriters(client, conversationId);
        refreshConversation(client, conversationId);
      }
      if (type === 'call') void refreshCalls(client);
    };
    socket.onclose = () => {
      socket = undefined;
      if (!isOver) tryLater();
    };
  }

  function tryLater() {
    timer = setTimeout(() => void connect(), wait);
    wait = Math.min(wait * 2, LONGEST_WAIT);
  }

  /** The network or the person is back: do not wait any longer. */
  function tryNow() {
    if (timer === undefined || document.visibilityState === 'hidden') return;
    clearTimeout(timer);
    void connect();
  }

  void connect();
  window.addEventListener('online', tryNow);
  document.addEventListener('visibilitychange', tryNow);
  return () => {
    isOver = true;
    clearTimeout(timer);
    socket?.close();
    window.removeEventListener('online', tryNow);
    document.removeEventListener('visibilitychange', tryNow);
  };
}

/** The browser goes straight to our server: Vercel does not pass WebSockets. The address comes from next.config.ts. */
const liveAddress = () => `${(process.env.SERVER_ADDRESS ?? '').replace(/^http/, 'ws')}/api/live`;

function refreshAll(client: QueryClient) {
  for (const key of ['conversations', 'conversation', 'messages', 'calls']) void client.invalidateQueries({ queryKey: [key] });
}
