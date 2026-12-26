// Список эфиров живёт в памяти сервера: в базе для них нет таблицы.
import { createHash, randomUUID } from 'node:crypto';
import { hostname } from 'node:os';

/** Человек, который получил токен. */
export type Person = {
  name: string; // случайное имя в комнате: LiveKit пишет имена в свои логи, поэтому там не userId
  tokenHash: string; // его сессия на нашем сайте
  tokenAt: number; // когда дали последний токен
  seenAt?: number; // когда его последний раз видели в комнате
};

export type Live = {
  id: string;
  ownerId: string;
  room: string; // имя комнаты в LiveKit
  owner: Person;
  viewers: Map<string, Person>; // userId → зритель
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
    roomStart: `${site}/`,
    all: () => [...lives.values()],
    get: (id: string) => lives.get(id),
    ofOwner: (ownerId: string) => [...lives.values()].find((live) => live.ownerId === ownerId),
    add(ownerId: string, tokenHash: string, now: number): Live {
      const id = randomUUID();
      const live: Live = { id, ownerId, room: `${site}/${id}`, owner: newPerson(tokenHash, now), viewers: new Map() };
      lives.set(id, live);
      return live;
    },
    remove: (id: string) => lives.delete(id),
  };
}

export const newPerson = (tokenHash: string, now: number): Person => ({ name: randomUUID(), tokenHash, tokenAt: now });
