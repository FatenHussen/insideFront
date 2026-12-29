import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import * as payments from '@/i18n/modules/payments';
import * as social from '@/i18n/modules/social';

/** Every literal `t('payments.…')` / `t('social.…')` key the finance screens use resolves to a string in both languages. */
const dir = fileURLToPath(new URL('.', import.meta.url));
const keys = { payments: new Set<string>(), social: new Set<string>() };
for (const file of readdirSync(dir).filter((f) => f.endsWith('.tsx'))) {
  for (const m of readFileSync(`${dir}/${file}`, 'utf8').matchAll(/\bt\('(payments|social)\.([\w.]+)'/g)) keys[m[1] as 'payments' | 'social'].add(m[2]!);
}

const lookup = (tree: unknown, path: string) =>
  path.split('.').reduce<unknown>((node, part) => (node && typeof node === 'object' ? (node as Record<string, unknown>)[part] : undefined), tree);

/** Reads `export const NAME = [...] as const` from an api module (importing it would boot i18n, which needs a DOM). */
const enumOf = (module: string, name: string): string[] => {
  const source = readFileSync(fileURLToPath(new URL(`../../api/modules/${module}.ts`, import.meta.url)), 'utf8');
  const body = new RegExp(`export const ${name} = \\[([^\\]]*)\\]`).exec(source)?.[1] ?? '';
  return [...body.matchAll(/'([\w-]+)'/g)].map((m) => m[1]!);
};

/** Enum values shown through `t(\`payments.<group>.${value}\`)`. */
const groups: [string, string[]][] = [
  ['status', enumOf('payments', 'PAYMENT_STATUSES')], ['purpose', enumOf('payments', 'PAYMENT_PURPOSES')],
  ['methods', enumOf('payments', 'PAYMENT_METHODS')], ['collections', enumOf('payments', 'PAYMENT_COLLECTIONS')],
  ['reconciliationStatus', enumOf('payments', 'RECONCILIATION_STATUSES')], ['placements', enumOf('payments', 'PROMOTION_PLACEMENTS')],
  ['targets', enumOf('payments', 'PROMOTION_TARGETS')], ['decisions', ['approved', 'rejected']],
  ['sources', ['callback', 'status_query', 'manual_review']],
];

describe('finance strings', () => {
  it('finds the keys and enums the screens use', () => {
    expect(keys.payments.size).toBeGreaterThan(40);
    expect(keys.social.size).toBeGreaterThan(10);
    for (const [, values] of groups) expect(values.length).toBeGreaterThan(1);
  });

  it.each([...keys.payments].sort())('payments.%s exists in ar and en', (key) => {
    expect(typeof lookup(payments.ar, key)).toBe('string');
    expect(typeof lookup(payments.en, key)).toBe('string');
  });

  it.each([...keys.social].sort())('social.%s exists in ar and en', (key) => {
    expect(typeof lookup(social.ar, key)).toBe('string');
    expect(typeof lookup(social.en, key)).toBe('string');
  });

  it.each(groups.flatMap(([group, values]) => values.map((v) => `${group}.${v}`)))('payments.%s is labelled', (key) => {
    expect(typeof lookup(payments.ar, key)).toBe('string');
    expect(typeof lookup(payments.en, key)).toBe('string');
  });

  it.each(enumOf('social', 'SOCIAL_STATUSES').map((s) => `status.${s}`))('social.%s is labelled', (key) => {
    expect(typeof lookup(social.ar, key)).toBe('string');
    expect(typeof lookup(social.en, key)).toBe('string');
  });
});
