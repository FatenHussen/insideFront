import { useQuery } from '@tanstack/react-query';
import { api } from '@/api';
import type { CatalogRecord } from '@/api/modules/settings';
import type { CatalogItem } from '@/domain/types';

/** Query-key root of the admin catalog lists. The public catalog (features/lookups.ts) lives under ['catalog']. */
export const ADMIN_CATALOG = 'admin-catalog';

/** A record's name (or label, for attributes and their options) in `lang`, falling back to the other language, then the code. */
export function recordName(r: CatalogRecord, lang: string): string {
  const ar = r.name_ar ?? r.label_ar ?? '';
  const en = r.name_en ?? r.label_en ?? '';
  return (lang === 'en' ? en || ar : ar || en) || r.code;
}

/** The name in the other language, shown under the main one in lists. */
export function otherName(r: CatalogRecord, lang: string): string {
  return (lang === 'en' ? r.name_ar ?? r.label_ar : r.name_en ?? r.label_en) ?? '';
}

export const itemName = (r: CatalogItem, lang: string) => (lang === 'en' ? r.name_en || r.name_ar : r.name_ar || r.name_en);

/**
 * The active regions as the public catalog serves them (≤ 500, with `parent_id`): the
 * governorate → region tree behind the pickers, and names for ids. Same query as
 * features/lookups.ts, so both share one cache entry.
 */
export function useRegionTree() {
  const q = useQuery({ queryKey: ['catalog', 'regions'], queryFn: () => api.catalog.list('regions'), staleTime: 30 * 60_000 });
  const all = q.data ?? [];
  const byId = new Map(all.map((r) => [r.id, r]));
  return {
    isPending: q.isPending,
    byId,
    governorates: all.filter((r) => !r.parent_id),
    childrenOf: (id: string) => all.filter((r) => r.parent_id === id),
  };
}

/** Every attribute definition (the API caps a page at 100), for option and mapping pickers. */
export function useAttributeDefinitions(enabled = true) {
  return useQuery({
    queryKey: [ADMIN_CATALOG, 'attributes', { per_page: 100 }],
    queryFn: () => api.settings.catalog('attributes', { per_page: 100 }),
    enabled,
    staleTime: 60_000,
  });
}
