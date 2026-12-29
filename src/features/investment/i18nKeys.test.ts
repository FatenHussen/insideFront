import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { ar, en } from '@/i18n/modules/investments';

/** Every literal `t('investments.…')` key these screens use resolves to a string in both languages. */
const FILES = ['InvestmentPage.tsx', 'Projects.tsx', 'Opportunities.tsx', 'Reviews.tsx', 'Interests.tsx', 'SubjectViews.tsx', 'InsideForms.tsx', 'investmentUi.tsx'];
const dir = fileURLToPath(new URL('.', import.meta.url));
const keys = new Set<string>();
for (const file of FILES) {
  for (const m of readFileSync(`${dir}/${file}`, 'utf8').matchAll(/\bt\('investments\.([\w.]+)'/g)) keys.add(m[1]!);
}

const lookup = (tree: unknown, path: string) =>
  path.split('.').reduce<unknown>((node, part) => (node && typeof node === 'object' ? (node as Record<string, unknown>)[part] : undefined), tree);

/** Reads `export const NAME = [...] as const` from the api module (importing it would boot i18n, which needs a DOM). */
const source = readFileSync(fileURLToPath(new URL('../../api/modules/investments.ts', import.meta.url)), 'utf8');
const enumOf = (name: string): string[] => {
  const body = new RegExp(`export const ${name} = \\[([^\\]]*)\\]`).exec(source)?.[1] ?? '';
  return [...body.matchAll(/'([\w-]+)'/g)].map((m) => m[1]!);
};

/** Enum values shown through `label('<group>', value)` or `t(\`investments.<group>.${value}\`)`. */
const groups: [string, string[]][] = [
  ['status', [...enumOf('INVESTMENT_STATUSES'), ...enumOf('UNIT_AVAILABILITIES'), 'open', 'decided']],
  ['subject', enumOf('REVIEW_SUBJECTS')], ['decision', ['approve', 'reject', 'request_changes']],
  ['construction', enumOf('CONSTRUCTION_STATUSES')], ['precision', [...enumOf('DELIVERY_PRECISIONS'), ...enumOf('START_PRECISIONS')]],
  ['payment', enumOf('PROJECT_PAYMENT_METHODS')], ['oppKind', enumOf('OPPORTUNITY_KINDS')], ['sectors', enumOf('OPPORTUNITY_SECTORS')],
  ['returnPeriod', enumOf('RETURN_PERIODS')], ['publisherType', ['developer', 'company', 'inside']],
  ['mediaKind', enumOf('PROJECT_MEDIA_KINDS')], ['mediaGroups', ['current_state', 'renders', 'plans']], ['fileKind', enumOf('OPPORTUNITY_FILE_KINDS')],
];

describe('investment strings', () => {
  it('finds the keys and enums the screens use', () => {
    expect(keys.size).toBeGreaterThan(60);
    for (const [, values] of groups) expect(values.length).toBeGreaterThan(1);
  });

  it.each([...keys].sort())('investments.%s exists in ar and en', (key) => {
    expect(typeof lookup(ar, key)).toBe('string');
    expect(typeof lookup(en, key)).toBe('string');
  });

  it.each(groups.flatMap(([group, values]) => values.map((v) => `${group}.${v}`)))('investments.%s is labelled', (key) => {
    expect(typeof lookup(ar, key)).toBe('string');
    expect(typeof lookup(en, key)).toBe('string');
  });
});
