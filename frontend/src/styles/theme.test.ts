import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync(new URL('./theme.css', `file://${import.meta.dirname.replaceAll('\\', '/')}/`), 'utf8');

describe('colours', () => {
  it('[001-AC21] tokens are neutral except one blue accent', () => {
    const colors = [...css.matchAll(/#[0-9a-f]{6}\b/gi)].map((m) => m[0].toLowerCase());
    const coloured = colors.filter((c) => !(c.slice(1, 3) === c.slice(3, 5) && c.slice(3, 5) === c.slice(5, 7)));
    expect(new Set(coloured).size).toBe(1);
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(coloured[0]!.slice(i, i + 2), 16));
    expect(b).toBeGreaterThan(Math.max(r!, g!));
    expect(css).toContain('--color-*: initial');
    expect(css).not.toMatch(/rgb\(|hsl\(|oklch\(/);
  });
});
