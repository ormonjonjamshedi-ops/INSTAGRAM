// The live connection (WebSocket) at /api/live:
//   1. the site gets a ticket with a usual request
//   2. it opens the connection and sends the ticket as the first message
//   3. the server answers { type: 'ready' }, and later { type: 'changed' or 'call', conversationId } or { type: 'typing', conversationId, userId }
import type { IncomingMessage, Server } from 'node:http';
import type { Duplex } from 'node:stream';
import { WebSocketServer, type WebSocket } from 'ws';
import type { PrismaClient } from '../../generated/prisma/client.js';
import { addLine, removeLine, takeTicket } from './live.hub.js';

const PATH = '/api/live';
const TICKET_WAIT = 10 * 1000; // a connection without a ticket is closed after 10 seconds
const CHECK_EVERY = 30 * 1000;
const MAX_MESSAGE = 1024; // a ticket is much shorter

export function startLive(server: Server, db: PrismaClient, appOrigin: string): void {
  const sockets = new WebSocketServer({ noServer: true, maxPayload: MAX_MESSAGE });

  server.on('upgrade', (req: IncomingMessage, socket: Duplex, head: Buffer) => {
    socket.on('error', () => socket.destroy());
    // The browser itself writes the Origin header, a page of another site cannot change it.
    if (req.url !== PATH || req.headers.origin !== appOrigin) {
      socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
      return;
    }
    sockets.handleUpgrade(req, socket, head, (ws) => welcome(db, ws));
  });

  const timer = setInterval(() => sockets.clients.forEach(checkAlive), CHECK_EVERY);
  server.on('close', () => clearInterval(timer));
}

function welcome(db: PrismaClient, ws: WebSocket): void {
  const wait = setTimeout(() => ws.terminate(), TICKET_WAIT);
  ws.on('error', () => ws.terminate());
  ws.on('close', () => {
    clearTimeout(wait);
    removeLine(ws);
  });
  // Only the first message matters. The site sends nothing else.
  ws.once('message', (data) => {
    clearTimeout(wait);
    enter(db, ws, String(data)).catch(() => ws.terminate());
  });
  ws.on('pong', () => silent.delete(ws));
}

async function enter(db: PrismaClient, ws: WebSocket, ticket: string): Promise<void> {
  const owner = takeTicket(ticket);
  if (!owner) return ws.terminate();

  addLine(ws, owner); // before the check: if the person logs out right now, this line is closed too
  const session = await db.session.findUnique({
    where: { tokenHash: owner.tokenHash, expiresAt: { gt: new Date() }, user: { bannedAt: null } },
    select: { expiresAt: true },
  });
  if (!session) return ws.terminate();
  sessionEnds.set(ws, session.expiresAt.getTime());
  ws.send(JSON.stringify({ type: 'ready' }));
}

const silent = new WeakSet<WebSocket>(); // they have not answered our last ping
const sessionEnds = new WeakMap<WebSocket, number>();

/** Closes a connection when nobody is there any more, or when its session is too old. */
function checkAlive(ws: WebSocket): void {
  const end = sessionEnds.get(ws) ?? Infinity;
  if (silent.has(ws) || end <= Date.now()) return ws.terminate();
  silent.add(ws);
  ws.ping();
}
