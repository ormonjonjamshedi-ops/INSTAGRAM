import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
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

  it('[001-AC17] every key used on a page exists', () => {
    const src = join(import.meta.dirname, '../..');
    const pages = readdirSync(src, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.tsx') && !f.includes('.test.'));
    const used = pages.flatMap((f) => [...readFileSync(join(src, f), 'utf8').matchAll(/\bt\('([^']+)'/g)].map((m) => m[1]));
    expect(used.length).toBeGreaterThan(5);
    // A page writes 'menu.more' or, for the texts of another file, 'auth:logout'.
    const known = Object.entries(resources.tg as Tree).flatMap(([file, tree]) => [...keys(tree as Tree, ''), ...keys(tree as Tree, `${file}:`)]);
    expect(used.filter((key) => !known.includes(key ?? ''))).toEqual([]);
  });
});
