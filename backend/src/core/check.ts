// Checks the body of a request with the rules of a module.
import type { z } from 'zod';
import { AppError } from './errors.js';

/** Returns the checked data or stops the request with the list of bad fields. */
export function check<T>(rules: z.ZodType<T>, body: unknown): T {
  const data = (body ?? {}) as Record<string, unknown>;
  const result = rules.safeParse(data);
  if (result.success) return result.data;

  const fields: Record<string, string> = {};
  for (const issue of result.error.issues) {
    if (issue.code === 'unrecognized_keys') {
      for (const key of issue.keys) fields[key] = 'INVALID';
      continue;
    }
    const name = String(issue.path[0]);
    const value = data[name];
    const isEmpty = value === undefined || value === null || (typeof value === 'string' && value.trim() === '');
    fields[name] = isEmpty ? 'REQUIRED' : reasonOf(issue);
  }
  throw new AppError(400, 'VALIDATION_ERROR', fields);
}

function reasonOf(issue: z.core.$ZodIssue): string {
  if (issue.code === 'too_small') return 'TOO_SHORT';
  if (issue.code === 'too_big') return 'TOO_LONG';
  // Our own rule can name its reason: .refine(..., { params: { reason: 'IN_FUTURE' } })
  if (issue.code === 'custom' && issue.params?.reason) return String(issue.params.reason);
  return 'INVALID';
}
