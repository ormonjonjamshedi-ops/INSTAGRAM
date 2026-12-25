// Место в ленте: раздел, точка и обычный cursor. Пример: following.MjAyNi0x...
import { AppError } from '../../core/errors.js';
import { makeCursor, readPage, type Page, type Place } from '../../core/page.js';

/** following: я и мои подписки. suggested: открытые аккаунты, на которые я не подписан. */
export type Section = 'following' | 'suggested';
export type FeedPage = Page & { section: Section };

export const makeFeedCursor = (section: Section, place: Place) => `${section}.${makeCursor(place)}`;

export function readFeedPage(query: { limit?: unknown; cursor?: unknown }): FeedPage {
  if (query.cursor === undefined) return { ...readPage(query), section: 'following' };
  const [, section, cursor] = /^(following|suggested)\.(.+)$/.exec(String(query.cursor)) ?? [];
  if (!cursor) throw new AppError(400, 'VALIDATION_ERROR', { cursor: 'INVALID' });
  return { ...readPage({ ...query, cursor }), section: section as Section };
}
