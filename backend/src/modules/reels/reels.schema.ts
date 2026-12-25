// Which reels are wanted: ?tab=all (also without the word) or ?tab=friends.
import { z } from 'zod';
import { AppError } from '../../core/errors.js';

const tabRules = z.enum(['all', 'friends']).default('all');

export function readTab(query: { tab?: unknown }): 'all' | 'friends' {
  const result = tabRules.safeParse(query.tab);
  if (!result.success) throw new AppError(400, 'VALIDATION_ERROR', { tab: 'INVALID' });
  return result.data;
}
