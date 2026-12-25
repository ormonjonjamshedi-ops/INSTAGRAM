import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync(new URL('./theme.css', `file://${import.meta.dirname.replaceAll('\\', '/')}/`), 'utf8');

/** The line with the colours of the ring of a new story (CR-017). */
const ring = css.match(/--background-image-story-ring:[^;]*;/)?.[0];
const withoutRing = css.replace(ring ?? '', '');

describe('colours', () => {
  it('[001-AC21] tokens are neutral except one blue accent, the red of a like and the ring of a story', () => {
    const colors = [...withoutRing.matchAll(/#[0-9a-f]{6}\b/gi)].map((m) => m[0].toLowerCase());
    const coloured = colors.filter((c) => !(c.slice(1, 3) === c.slice(3, 5) && c.slice(3, 5) === c.slice(5, 7)));
    expect(coloured.filter((c) => c === '#ff3040')).toHaveLength(1); // the same in light and dark
    const blue = [...new Set(coloured)].filter((c) => c !== '#ff3040');
    expect(blue).toHaveLength(1);
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(blue[0]!.slice(i, i + 2), 16));
    expect(b).toBeGreaterThan(Math.max(r!, g!));
    expect(css).toContain('--color-*: initial');
    expect(css).not.toMatch(/rgb\(|hsl\(|oklch\(/);
  });

  it('[012-AC7] only the ring of a story has many colours', () => {
    expect(ring?.match(/#[0-9a-f]{6}/g)?.length).toBeGreaterThanOrEqual(4);
    const src = join(import.meta.dirname, '..');
    const files = readdirSync(src, { recursive: true, encoding: 'utf8' }).filter((f) => /(?<!\.test)\.tsx?$/.test(f));
    const coloured = files.filter((f) => /story-ring(?!')/.test(readFileSync(join(src, f), 'utf8')));
    expect(coloured.map((f) => f.replaceAll('\\', '/'))).toEqual(['features/stories/story-ring.tsx']);
  });

  it('[008-AC9] only the heart is red', () => {
    const src = join(import.meta.dirname, '..');
    const files = readdirSync(src, { recursive: true, encoding: 'utf8' }).filter((f) => /(?<!\.test)\.tsx?$/.test(f));
    const red = files.filter((f) => /-like\b(?!-)|--like/.test(readFileSync(join(src, f), 'utf8').replaceAll('animate-like', '')));
    expect(red.map((f) => f.replaceAll('\\', '/'))).toEqual(['features/likes/heart-button.tsx']);
  });

  it('[001-AC21] components use only the tokens, never their own colours', () => {
    const src = join(import.meta.dirname, '..');
    const files = readdirSync(src, { recursive: true, encoding: 'utf8' }).filter((f) => /(?<!\.test)\.tsx?$/.test(f));
    expect(files.length).toBeGreaterThan(10);
    const ownColour = /#[0-9a-f]{3,8}\b|\b(rgb|hsl|oklch)a?\(/i;
    expect(files.filter((f) => ownColour.test(readFileSync(join(src, f), 'utf8')))).toEqual([]);
    expect(css).not.toMatch(/#[0-9a-f]{3,4}\b(?![0-9a-f])/i);
  });
});
