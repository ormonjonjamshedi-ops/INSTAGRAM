// Список эфиров живёт в памяти сервера: в базе для них нет таблицы.
import { createHash, randomUUID } from 'node:crypto';
import { hostname } from 'node:os';

export type Live = {
  id: string;
  ownerId: string;
  room: string; // имя комнаты в LiveKit
  people: Map<string, string>; // userId → случайное имя в комнате
};

export type LiveStore = ReturnType<typeof createStore>;

/**
 * Начало имени комнаты: localhost и Render не трогают комнаты друг друга.
 * У localhost есть ещё метка компьютера, чтобы и два ноутбука не закрывали эфиры друг друга.
 * У Render её нет: там имя компьютера меняется при каждом deploy, и старые комнаты было бы не найти.
 */
export function siteMark(appOrigin: string, computer = hostname()): string {
  const { host, hostname: name } = new URL(appOrigin);
  if (name !== 'localhost' && name !== '127.0.0.1') return host;
  return `${host}-${createHash('sha256').update(computer).digest('hex').slice(0, 8)}`;
}

/** `site` это siteMark(): с него начинается имя каждой комнаты. */
export function createStore(site: string) {
  const lives = new Map<string, Live>();
  return {
    get: (id: string) => lives.get(id),
    ofOwner: (ownerId: string) => [...lives.values()].find((live) => live.ownerId === ownerId),
    add(ownerId: string): Live {
      const id = randomUUID();
      const live = { id, ownerId, room: `${site}/${id}`, people: new Map() };
      lives.set(id, live);
      return live;
    },
    remove: (id: string) => lives.delete(id),
  };
}

/** Имя человека в комнате. LiveKit пишет его в свои логи, поэтому там не userId, а случайные буквы. */
export function nameInRoom(live: Live, userId: string): string {
  const name = live.people.get(userId) ?? randomUUID();
  live.people.set(userId, name);
  return name;
}
