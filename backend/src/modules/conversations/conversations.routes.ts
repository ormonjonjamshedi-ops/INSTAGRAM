// /api/conversations: my conversations and their messages. /api/messages/<id>: one message.
import { Router } from 'express';
import { requireUser, type Me } from '../../core/auth.js';
import { check } from '../../core/check.js';
import { AppError } from '../../core/errors.js';
import { hasNoZero } from '../../core/user-rules.js';
import type { PrismaClient } from '../../generated/prisma/client.js';
import {
  groupEditRules, groupRules, membersRules, messageRules, openOnceRules, openRules, reactionRules, readBox, readPart, readRules,
} from './conversations.schema.js';
import {
  acceptConversation, clearConversation, countConversations, declineConversation, getConversation, listConversations, muteConversation,
  openConversation, readConversation, startTyping,
} from './conversations.service.js';
import { addMembers, createGroup, editGroup, listMembers, removeMember } from './groups.service.js';
import { deleteMessage, listMessages, sendMessage } from './messages.service.js';
import { openOnce } from './once.service.js';
import { removeReaction, setReaction } from './reactions.service.js';

export function conversationRoutes(db: PrismaClient): Router {
  const router = Router();
  router.use(requireUser(db));
  router.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store'); // the browser must not keep private messages
    next();
  });

  router.post('/', async (req, res) => {
    const me = res.locals.user as Me;
    res.json({ conversation: await openConversation(db, me.id, check(openRules, req.body).userId) });
  });

  router.get('/', async (req, res) => {
    const me = res.locals.user as Me;
    res.json(await listConversations(db, me.id, readBox(req.query)));
  });

  router.get('/counts', async (_req, res) => {
    const me = res.locals.user as Me;
    res.json(await countConversations(db, me.id));
  });

  router.post('/groups', async (req, res) => {
    const me = res.locals.user as Me;
    res.status(201).json({ conversation: await createGroup(db, me.id, check(groupRules, req.body)) });
  });

  router.patch('/:id/group', async (req, res) => {
    const me = res.locals.user as Me;
    res.json({ conversation: await editGroup(db, me.id, readId(req.params.id), check(groupEditRules, req.body)) });
  });

  router.get('/:id/members', async (req, res) => {
    const me = res.locals.user as Me;
    res.json({ items: await listMembers(db, me.id, readId(req.params.id)) });
  });

  router.post('/:id/members', async (req, res) => {
    const me = res.locals.user as Me;
    await addMembers(db, me.id, readId(req.params.id), check(membersRules, req.body).userIds);
    res.status(204).end();
  });

  router.delete('/:id/members/:userId', async (req, res) => {
    const me = res.locals.user as Me;
    await removeMember(db, me.id, readId(req.params.id), readId(req.params.userId));
    res.status(204).end();
  });

  router.get('/:id', async (req, res) => {
    const me = res.locals.user as Me;
    res.json({ conversation: await getConversation(db, me.id, readId(req.params.id)) });
  });

  router.get('/:id/messages', async (req, res) => {
    const me = res.locals.user as Me;
    res.json(await listMessages(db, me.id, readId(req.params.id), readPart(req.query).before));
  });

  router.post('/:id/messages', async (req, res) => {
    const me = res.locals.user as Me;
    const message = await sendMessage(db, me.id, readId(req.params.id), check(messageRules, req.body));
    res.status(201).json({ message });
  });

  router.post('/:id/typing', async (req, res) => {
    const me = res.locals.user as Me;
    await startTyping(db, me.id, readId(req.params.id));
    res.status(204).end();
  });

  router.put('/:id/read', async (req, res) => {
    const me = res.locals.user as Me;
    await readConversation(db, me.id, readId(req.params.id), check(readRules, req.body).number);
    res.status(204).end();
  });

  router.put('/:id/mute', async (req, res) => {
    const me = res.locals.user as Me;
    await muteConversation(db, me.id, readId(req.params.id), true);
    res.status(204).end();
  });

  router.delete('/:id/mute', async (req, res) => {
    const me = res.locals.user as Me;
    await muteConversation(db, me.id, readId(req.params.id), false);
    res.status(204).end();
  });

  router.delete('/:id', async (req, res) => {
    const me = res.locals.user as Me;
    await clearConversation(db, me.id, readId(req.params.id));
    res.status(204).end();
  });

  router.post('/:id/accept', async (req, res) => {
    const me = res.locals.user as Me;
    await acceptConversation(db, me.id, readId(req.params.id));
    res.status(204).end();
  });

  router.post('/:id/decline', async (req, res) => {
    const me = res.locals.user as Me;
    await declineConversation(db, me.id, readId(req.params.id));
    res.status(204).end();
  });

  return router;
}

export function messageRoutes(db: PrismaClient): Router {
  const router = Router();

  router.delete('/:id', requireUser(db), async (req, res) => {
    const me = res.locals.user as Me;
    await deleteMessage(db, me.id, readId(req.params.id));
    res.status(204).end();
  });

  router.post('/:id/open', requireUser(db), async (req, res) => {
    const me = res.locals.user as Me;
    const { mimeType, data } = await openOnce(db, me.id, readId(req.params.id), check(openOnceRules, req.body).openId);
    res.set({ 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }); // no-store: the browser keeps no copy
    res.type(mimeType).send(data);
  });

  router.put('/:id/reaction', requireUser(db), async (req, res) => {
    const me = res.locals.user as Me;
    await setReaction(db, me.id, readId(req.params.id), check(reactionRules, req.body).emoji);
    res.status(204).end();
  });

  router.delete('/:id/reaction', requireUser(db), async (req, res) => {
    const me = res.locals.user as Me;
    await removeReaction(db, me.id, readId(req.params.id));
    res.status(204).end();
  });

  return router;
}

/** The database cannot search for the character \0, so there is no such conversation or message. */
function readId(part: unknown): string {
  const id = String(part);
  if (!hasNoZero(id)) throw new AppError(404, 'NOT_FOUND');
  return id;
}
