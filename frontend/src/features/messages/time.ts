// Times in messages. Only numbers: not every browser knows the Tajik names of the months.
const clock = { hour: '2-digit', minute: '2-digit' } as const;

/** Today: 14:05. Another day: 24.12.2026 */
export function shortTime(date: string, now = new Date()): string {
  const day = new Date(date);
  const isToday = day.toDateString() === now.toDateString();
  return isToday ? day.toLocaleTimeString('ru-RU', clock) : day.toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

/** Today: 14:05. Another day: 24.12.2026, 14:05 */
export function fullTime(date: string, now = new Date()): string {
  const time = new Date(date).toLocaleTimeString('ru-RU', clock);
  const short = shortTime(date, now);
  return short === time ? time : `${short}, ${time}`;
}

const HOUR = 60 * 60 * 1000;

/** Is there a long pause between two messages? Then the time stands between them. */
export const isLongPause = (before: string | undefined, after: string) =>
  before === undefined || new Date(after).getTime() - new Date(before).getTime() > HOUR;

/** 65 seconds are 1:05 */
export function clockOf(seconds: number): string {
  const whole = Math.round(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}
