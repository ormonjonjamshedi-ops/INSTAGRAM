import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync(new URL('./theme.css', `file://${import.meta.dirname.replaceAll('\\', '/')}/`), 'utf8');

/** The line with the colours of the ring of a new story (CR-017). */
const ring = css.match(/--background-image-story-ring:[^;]*;/)?.[0];
const mine = css.match(/--background-image-my-message:[^;]*;/)?.[0]; // my own message (CR-028)
const withoutGradients = css.replace(ring ?? '', '').replace(mine ?? '', '');

describe('colours', () => {
  it('[001-AC21] tokens are neutral except one blue accent, the red of a like, the ring of a story and my messages', () => {
    const colors = [...withoutGradients.matchAll(/#[0-9a-f]{6}\b/gi)].map((m) => m[0].toLowerCase());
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

  it('[029-AC1] only my messages have the purple, and white can be read on both ends', () => {
    const ends = mine?.match(/#[0-9a-f]{6}/g) ?? [];
    expect(ends).toEqual(['#a033ff', '#3b5bff']);
    for (const end of ends) {
      const [r, g, b] = [1, 3, 5].map((i) => {
        const part = parseInt(end.slice(i, i + 2), 16) / 255;
        return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
      }) as [number, number, number];
      expect(1.05 / (0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05)).toBeGreaterThanOrEqual(4.5);
    }
    const src = join(import.meta.dirname, '..');
    const files = readdirSync(src, { recursive: true, encoding: 'utf8' }).filter((f) => /(?<!\.test)\.tsx?$/.test(f));
    const users = files.filter((f) => readFileSync(join(src, f), 'utf8').includes('bg-my-message'));
    expect(users.map((f) => f.replaceAll('\\', '/'))).toEqual(['features/messages/bubble-style.ts']);
  });

  it('[008-AC9] only the heart is red', () => {
    const src = join(import.meta.dirname, '..');
    const files = readdirSync(src, { recursive: true, encoding: 'utf8' }).filter((f) => /(?<!\.test)\.tsx?$/.test(f));
    const red = files.filter((f) => /-like\b(?!-)|--like/.test(readFileSync(join(src, f), 'utf8').replaceAll('animate-like', '')));
    // The flying hearts of a live broadcast (018-AC17) are likes too.
    expect(red.map((f) => f.replaceAll('\\', '/'))).toEqual(['features/likes/heart-button.tsx', 'features/lives/live-frame.tsx']);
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
