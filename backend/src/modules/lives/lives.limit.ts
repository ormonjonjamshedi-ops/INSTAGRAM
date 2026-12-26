// Не больше `max` раз в секунду от одного человека. Иначе один зритель засыплет весь эфир.
import { AppError } from '../../core/errors.js';

const SECOND = 1000;

export function createLimit(max: number) {
  const recent = new Map<string, number[]>();
  return (userId: string, now = Date.now()) => {
    // Кто молчит дольше секунды, того забываем: список не растёт.
    for (const [id, times] of recent) if (times.at(-1)! <= now - SECOND) recent.delete(id);
    const times = (recent.get(userId) ?? []).filter((time) => time > now - SECOND);
    if (times.length >= max) throw new AppError(429, 'TOO_SOON');
    recent.set(userId, [...times, now]);
  };
}
