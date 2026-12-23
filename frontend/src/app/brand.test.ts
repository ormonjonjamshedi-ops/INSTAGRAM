import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const src = join(import.meta.dirname, '..');
const files = readdirSync(src, { recursive: true, withFileTypes: true })
  .filter((d) => d.isFile() && !/\.test\.tsx?$/.test(d.name))
  .map((d) => join(d.parentPath, d.name));

describe('brand', () => {
  it('[001-AC23] no Instagram name in the site', () => {
    const all = [...files, join(src, '../index.html')];
    expect(all.length).toBeGreaterThan(1);
    expect(all.filter((f) => /instagram|инстаграм/i.test(readFileSync(f, 'utf8')))).toEqual([]);
  });
});
