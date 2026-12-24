import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const site = `${import.meta.dirname}/../..`;
const html = new DOMParser().parseFromString(readFileSync(`${site}/index.html`, 'utf8'), 'text/html');

/** The file in "public" that <link rel="…"> of index.html points to. */
function linkedFile(rel: string): string {
  return `${site}/public${html.querySelector(`link[rel="${rel}"]`)?.getAttribute('href')}`;
}

describe('icons', () => {
  it('[023-AC3] the tab has the icon', () => {
    const file = linkedFile('icon');
    expect(existsSync(file)).toBe(true);
    expect(readFileSync(file, 'utf8')).toContain('aria-label="Lahza"');
    expect(html.title).toBe('Lahza');
  });

  it('[023-AC4] the phone icon is 180×180 without transparency', () => {
    const file = linkedFile('apple-touch-icon');
    expect(existsSync(file)).toBe(true);
    const png = readFileSync(file);
    expect(png.toString('latin1', 1, 4)).toBe('PNG');
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([180, 180]);
    expect(png[25]).toBe(2); // colour type 2: red, green, blue and no transparency
  });
});
