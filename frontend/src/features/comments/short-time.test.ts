import { expect, it } from 'vitest';
import { shortTime } from './short-time';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

it.each([
  [-5 * MINUTE, 'now', 0], // the clock of the computer is behind
  [59_999, 'now', 0],
  [MINUTE, 'minutes', 1],
  [59 * MINUTE, 'minutes', 59],
  [2 * HOUR + 59 * MINUTE, 'hours', 2],
  [DAY, 'days', 1],
  [6 * DAY, 'days', 6],
  [7 * DAY, 'weeks', 1],
  [400 * DAY, 'weeks', 57],
])('[009-AC5] %i ms ago is "%s" %i', (passed, unit, number) => {
  const now = Date.parse('2026-12-25T12:00:00.000Z');
  expect(shortTime(new Date(now - passed).toISOString(), now)).toEqual({ unit, number });
});
