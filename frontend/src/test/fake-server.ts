// A small fake server for the tests. It remembers what the site has sent.
import { vi } from 'vitest';
import type { Me } from '../features/auth/use-me';
import type { Profile } from '../features/profile/use-profile';

export const anna: Me = {
  id: '1', fullName: 'Anna Karimova', username: 'anna', email: 'anna@example.com', phone: '+992901234567',
  bio: '', birthDate: null, phoneVisible: false, avatarUrl: null, isAdmin: false,
};

export const profileOf = (user: Me, changes: Partial<Profile> = {}): Profile => ({
  id: user.id, username: user.username, fullName: user.fullName, bio: user.bio, avatarUrl: user.avatarUrl, phone: null,
  counts: { posts: 0, followers: 0, following: 0 }, isMe: true, followState: 'none', isPrivate: false, canViewContent: true, isBlocked: false, ...changes,
});

export const refuse = (status: number, code: string, fields?: Record<string, string>) =>
  Response.json({ error: { code, fields } }, { status });
export const noNetwork = () => Promise.reject(new TypeError('no network'));

type Answer = () => Response | Promise<Response>;

/** `answers` has keys like "PATCH /me". `state.me` is the user of the session, null is a guest. */
export function startFakeServer(me: Me | null = anna) {
  const state = {
    me,
    sent: [] as { what: string; body: unknown }[],
    answers: {} as Record<string, Answer>,
  };
  const saved = () => Response.json({ user: state.me });

  vi.stubGlobal('fetch', async (url: string, init: RequestInit = {}) => {
    const what = `${init.method ?? 'GET'} ${url.replace('/api', '')}`;
    const body = typeof init.body === 'string' ? JSON.parse(init.body) : init.body;
    const own = state.answers[what] ?? state.answers[what.split('?')[0]!];
    // Every page asks for the ticket and every letter in a chat says "I am writing": the usual tests do not count them.
    const isLive = /^POST \/(live\/ticket|conversations\/[^/]+\/typing)$/.test(what) && !own;
    if (init.method && init.method !== 'GET' && !isLive) state.sent.push({ what, body });
    if (own) return own();

    if (what === 'GET /health') return Response.json({ status: 'ok', database: 'ok' });
    if (what === 'GET /auth/options') return Response.json({ emailCode: false });
    if (what === 'POST /auth/register') state.me = anna;
    if (!state.me) return refuse(401, 'UNAUTHENTICATED');
    if (what === 'GET /me' || what === 'POST /auth/register') return saved();
    if (what === `GET /users/${state.me.username}`) return Response.json({ profile: profileOf(state.me) });
    const path = what.split('?')[0]!;
    if (path === 'GET /me/follow-requests') return Response.json({ items: [], nextCursor: null, total: 0 });
    if (path === 'GET /me/notifications') return Response.json({ items: [], nextCursor: null, seenAt: null });
    if (path === 'GET /me/notifications/count') return Response.json({ total: 0 });
    if (/^GET \/users\/(suggestions|[^/]+\/(followers|following|posts))$/.test(path)) return Response.json({ items: [], nextCursor: null });
    if (/^GET \/posts\/[^/]+\/comments$/.test(path)) return Response.json({ items: [], nextCursor: null, canReact: true });
    if (path === 'GET /me/privacy') return Response.json({ isPrivate: false });
    if (/^GET \/search\//.test(path)) return Response.json({ items: [], nextCursor: null });
    if (path === 'POST /live/ticket') return new Promise(() => {}); // no live connection in the usual tests
    if (/^POST \/conversations\/[^/]+\/typing$/.test(path)) return new Response(null, { status: 204 });
    if (path === 'GET /conversations/counts') return Response.json({ unread: 0, requests: 0 });
    if (path === 'GET /calls') return Response.json({ enabled: false, items: [] });
    if (path === 'GET /conversations') return Response.json({ items: [], nextCursor: null });
    if (path === 'GET /stories' || path === 'GET /me/stories/archive') return Response.json({ items: [], nextCursor: null });
    if (/^GET \/users\/[^/]+\/stories$/.test(path)) return Response.json({ group: null });
    if (path === 'GET /reels' || path === 'GET /me/liked-reels' || /^GET \/(users|posts)\/[^/]+\/(reels|likes)$/.test(path)) return Response.json({ items: [], nextCursor: null });
    if (path === 'GET /lives') return Response.json({ enabled: false, items: [] });
    if (path === 'GET /feed') return Response.json({ items: [], nextCursor: null });
    if (/^GET \/users\/[^/]+\/reposts$/.test(path)) return Response.json({ items: [], nextCursor: null });
    if (path === 'GET /products/suggested') return Response.json({ items: [], nextCursor: null });
    if (path === 'GET /ads') return Response.json({ items: [], nextCursor: null });
    if (path === 'GET /me/blocked') return Response.json({ items: [], nextCursor: null });
    if (path === 'GET /me/saved') return Response.json({ items: [], nextCursor: null });
    if (what === 'PATCH /me') Object.assign((state.me = { ...state.me }), body);
    if (what.startsWith('POST /media')) return Response.json({ media: { id: 'photo', url: '/api/media/photo' } }, { status: 201 });
    if (what === 'PUT /me/avatar') state.me = { ...state.me, avatarUrl: '/api/media/photo' };
    if (what === 'DELETE /me/avatar') state.me = { ...state.me, avatarUrl: null };
    if (what === 'DELETE /me') {
      state.me = null;
      return new Response(null, { status: 204 });
    }
    return ['PATCH /me', 'PUT /me/avatar', 'DELETE /me/avatar'].includes(what) ? saved() : refuse(404, 'NOT_FOUND');
  });
  return state;
}
