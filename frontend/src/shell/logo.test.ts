import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { metadata } from '../app/layout';

const publicFolder = `${import.meta.dirname}/../../public`;
const icons = metadata.icons as { icon: { url: string }; apple: string };

describe('icons', () => {
  it('[023-AC3] the tab has the icon', () => {
    const file = publicFolder + icons.icon.url;
    expect(existsSync(file)).toBe(true);
    expect(readFileSync(file, 'utf8')).toContain('aria-label="Lahza"');
    expect(metadata.title).toBe('Lahza');
  });

  it('[023-AC4] the phone icon is 180×180 without transparency', () => {
    const file = publicFolder + icons.apple;
    expect(existsSync(file)).toBe(true);
    const png = readFileSync(file);
    expect(png.toString('latin1', 1, 4)).toBe('PNG');
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([180, 180]);
    expect(png[25]).toBe(2); // colour type 2: red, green, blue and no transparency
  });
});
