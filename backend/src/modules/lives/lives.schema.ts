// Текст комментария в эфире: 1–200 знаков.
import { z } from 'zod';
import { hasNoZero } from '../../core/user-rules.js';

const MAX_TEXT = 200;

export const commentRules = z.object({ text: z.string().trim().min(1).max(MAX_TEXT).refine(hasNoZero) });
