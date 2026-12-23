import { describe, expect, it } from 'vitest';
import { resources } from './index';

type Tree = { [key: string]: string | Tree };

const keys = (tree: Tree, prefix: string): string[] =>
  Object.entries(tree).flatMap(([k, v]) =>
    typeof v === 'string' ? (v.trim() ? [`${prefix}${k}`] : []) : keys(v, `${prefix}${k}.`),
  );

/** "<language>:<namespace>.<key>" for every key another language has and this one lacks. */
function missingKeys(locales: Record<string, Tree>): string[] {
  const all = new Set(Object.values(locales).flatMap((l) => keys(l, '')));
  return Object.entries(locales).flatMap(([lang, tree]) => {
    const own = new Set(keys(tree, ''));
    return [...all].filter((k) => !own.has(k)).map((k) => `${lang}:${k}`);
  });
}

describe('translations', () => {
  it('[001-AC17] every key exists in tg, ru and en', () => {
    expect(Object.keys(resources).sort()).toEqual(['en', 'ru', 'tg']);
    expect(missingKeys(resources as Record<string, Tree>)).toEqual([]);
  });

  it('[001-AC17] a missing key is reported by name', () => {
    expect(missingKeys({ tg: { shell: { a: 'x', b: 'y' } }, ru: { shell: { a: 'x', b: ' ' } } })).toEqual(['ru:shell.b']);
  });
});
