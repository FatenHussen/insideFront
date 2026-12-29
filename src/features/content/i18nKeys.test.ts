import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { ar, en } from '@/i18n/modules/content';

/** Every literal `t('content.…')` key the content screens use resolves to a string in both languages. */
const dir = fileURLToPath(new URL('.', import.meta.url));
const keys = new Set<string>();
for (const file of readdirSync(dir).filter((f) => f.endsWith('.tsx'))) {
  for (const m of readFileSync(`${dir}/${file}`, 'utf8').matchAll(/\bt\('content\.([\w.]+)'/g)) keys.add(m[1]!);
}

const lookup = (tree: unknown, path: string) =>
  path.split('.').reduce<unknown>((node, part) => (node && typeof node === 'object' ? (node as Record<string, unknown>)[part] : undefined), tree);

describe('content strings', () => {
  it('finds the keys the screens use', () => {
    expect(keys.size).toBeGreaterThan(50);
  });

  it.each([...keys].sort())('content.%s exists in ar and en', (key) => {
    expect(typeof lookup(ar, key)).toBe('string');
    expect(typeof lookup(en, key)).toBe('string');
  });
});
