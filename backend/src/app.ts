// Builds the server and tells it which code answers which address.
import express, { type Express } from 'express';
import { errorHandler, notFound } from './core/errors.js';
import type { SendMail } from './core/mail.js';
import { checkOrigin } from './core/origin.js';
import { prisma } from './core/prisma.js';
import { adRoutes } from './modules/ads/ads.routes.js';
import { adminRoutes } from './modules/admin/admin.routes.js';
import { authRoutes } from './modules/auth/auth.routes.js';
import { resetRoutes } from './modules/auth/reset.routes.js';
import { blockRoutes, myBlockedRoutes } from './modules/blocks/blocks.routes.js';
import { callRoutes, startCallRoutes } from './modules/calls/calls.routes.js';
import type { Calls } from './modules/calls/calls.service.js';
import { commentRoutes, postCommentRoutes } from './modules/comments/comments.routes.js';
import { conversationRoutes, messageRoutes } from './modules/conversations/conversations.routes.js';
import { followRequestRoutes, followRoutes, myFollowerRoutes, privacyRoutes } from './modules/follows/follows.routes.js';
import { feedRoutes } from './modules/feed/feed.routes.js';
import { healthRoutes } from './modules/health/health.routes.js';
import { likeRoutes } from './modules/likes/likes.routes.js';
import { liveRoutes } from './modules/live/live.routes.js';
import { livesRoutes } from './modules/lives/lives.routes.js';
import { createLives } from './modules/lives/lives.service.js';
import { mediaRoutes } from './modules/media/media.routes.js';
import { notificationRoutes } from './modules/notifications/notifications.routes.js';
import { postRoutes, userPostRoutes } from './modules/posts/posts.routes.js';
import { meRoutes } from './modules/users/me.routes.js';
import { likedReelRoutes, reelRoutes, userReelRoutes } from './modules/reels/reels.routes.js';
import { productRoutes, sellerRoutes, userProductRoutes } from './modules/products/products.routes.js';
import { reportRoutes } from './modules/reports/reports.routes.js';
import { repostRoutes, userRepostRoutes } from './modules/reposts/reposts.routes.js';
import { mySavedRoutes, saveRoutes } from './modules/saves/saves.routes.js';
import { myStoryRoutes, storyRoutes, userStoryRoutes } from './modules/stories/stories.routes.js';
import { searchRoutes } from './modules/search/search.routes.js';
import { usersRoutes } from './modules/users/users.routes.js';

/**
 * Without `sendMail` the registration works without the code from the email, and there is no "Forgot password?".
 * Without the keys of LiveKit there are no `calls`, and `lives` is off: the site shows no button of the live broadcast.
 */
export function createApp(
  db = prisma(), appOrigin = 'http://localhost:5173', sendMail?: SendMail, calls?: Calls, lives = createLives(db, appOrigin),
): Express {
  const app = express();
  app.disable('x-powered-by'); // do not tell visitors which framework we use
  app.use('/api', checkOrigin(appOrigin));
  app.use(express.json()); // turns the JSON body into req.body

  // Every new feature adds its own line here.
  app.use('/api/health', healthRoutes(db));
  app.use('/api/auth', authRoutes(db, appOrigin, sendMail));
  app.use('/api/auth/reset', resetRoutes(db, sendMail));
  app.use('/api/feed', feedRoutes(db));
  app.use('/api/me', meRoutes(db, appOrigin));
  app.use('/api/me/follow-requests', followRequestRoutes(db));
  app.use('/api/me/followers', myFollowerRoutes(db));
  app.use('/api/me/blocked', myBlockedRoutes(db));
  app.use('/api/me/notifications', notificationRoutes(db));
  app.use('/api/me/privacy', privacyRoutes(db));
  app.use('/api/me/liked-reels', likedReelRoutes(db));
  app.use('/api/me/seller', sellerRoutes(db));
  app.use('/api/me/saved', mySavedRoutes(db));
  app.use('/api/users', followRoutes(db)); // стоит раньше usersRoutes: suggestions здесь не имя человека
  app.use('/api/users', blockRoutes(db));
  app.use('/api/users', usersRoutes(db));
  app.use('/api/media', mediaRoutes(db));
  app.use('/api/posts', likeRoutes(db));
  app.use('/api/posts', repostRoutes(db));
  app.use('/api/posts', saveRoutes(db));
  app.use('/api/posts', postCommentRoutes(db));
  app.use('/api/posts', postRoutes(db));
  app.use('/api/products', productRoutes(db));
  app.use('/api/ads', adRoutes(db));
  app.use('/api/users', userProductRoutes(db));
  app.use('/api/comments', commentRoutes(db));
  app.use('/api/users', userPostRoutes(db));
  app.use('/api/search', searchRoutes(db));
  app.use('/api/users', userRepostRoutes(db));
  app.use('/api/conversations', startCallRoutes(db, calls));
  app.use('/api/conversations', conversationRoutes(db));
  app.use('/api/calls', callRoutes(db, calls));
  app.use('/api/messages', messageRoutes(db));
  app.use('/api/live', liveRoutes(db));
  app.use('/api/lives', livesRoutes(db, lives));
  app.use('/api/reels', reelRoutes(db));
  app.use('/api/users', userReelRoutes(db));
  app.use('/api/stories', storyRoutes(db));
  app.use('/api/me/stories', myStoryRoutes(db));
  app.use('/api/users', userStoryRoutes(db));
  app.use('/api/reports', reportRoutes(db));
  app.use('/api/admin', adminRoutes(db));

  // These two stay last: they run when nothing above has answered.
  app.use(notFound);
  app.use(errorHandler);

  return app;
}
