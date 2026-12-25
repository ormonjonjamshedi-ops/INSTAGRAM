const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const WEEK = 7 * DAY;

/** How long ago was it? For example { unit: 'hours', number: 2 }. The words are in comments.json, "time". */
export function shortTime(date: string, now = Date.now()) {
  const passed = now - Date.parse(date);
  if (passed < MINUTE) return { unit: 'now', number: 0 } as const;
  if (passed < HOUR) return { unit: 'minutes', number: Math.floor(passed / MINUTE) } as const;
  if (passed < DAY) return { unit: 'hours', number: Math.floor(passed / HOUR) } as const;
  if (passed < WEEK) return { unit: 'days', number: Math.floor(passed / DAY) } as const;
  return { unit: 'weeks', number: Math.floor(passed / WEEK) } as const;
}
