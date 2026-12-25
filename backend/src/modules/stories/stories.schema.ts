// The rules of what the site may send about stories.
import { z } from 'zod';

/** A story is one file that is already on the server (POST /api/media). */
export const storyRules = z.strictObject({ mediaId: z.uuid() });
