import { useQueries, useQuery } from '@tanstack/react-query';
import { api } from '@/api';
import { can } from '@/domain/rbac';
import type { CatalogItem, StaffMember } from '@/domain/types';
import { useCurrentUser, usePermissions } from '@/features/auth/sessionStore';
import { localName } from '@/lib/format';

const LONG = 30 * 60_000;

/**
 * Catalog names for objects that carry only ids (AdminRequest.criteria). Read from the
 * public catalog, so it works whatever the staff member's permissions; neighborhoods are
 * loaded per region. A record that is inactive or unknown resolves to null.
 */
export function useCatalogNames(regionIds: readonly (string | null | undefined)[] = []) {
  const base = useQueries({
    queries: (['property-purposes', 'property-types', 'regions'] as const).map((resource) => ({
      queryKey: ['catalog', resource], queryFn: () => api.catalog.list(resource), staleTime: LONG,
    })),
  });
  const regions = [...new Set(regionIds.filter((id): id is string => !!id))].sort();
  const hoods = useQueries({
    queries: regions.map((regionId) => ({
      queryKey: ['catalog', 'neighborhoods', regionId], queryFn: () => api.catalog.list('neighborhoods', { regionId }), staleTime: LONG,
    })),
  });

  const byId = new Map<string, CatalogItem>();
  for (const q of [...base, ...hoods]) for (const item of q.data ?? []) byId.set(item.id, item);
  const item = (id: string | null | undefined) => (id ? byId.get(id) : undefined);
  return {
    item,
    name: (id: string | null | undefined) => {
      const found = item(id);
      return found ? localName(found) : null;
    },
  };
}

/**
 * Staff names by id (actors in timelines and logs, assignees). GET /staff needs staff.view;
 * without it only the signed-in member's own name is known and `members` is undefined.
 */
export function useStaffDirectory() {
  const me = useCurrentUser();
  const allowed = can(usePermissions(), 'staff.view');
  const q = useQuery({
    queryKey: ['staff', 'directory'],
    queryFn: () => api.staff.list({ perPage: 100 }),
    enabled: allowed,
    staleTime: 5 * 60_000,
  });
  const members: StaffMember[] | undefined = q.data?.data;
  return {
    allowed,
    members,
    name: (id: string | null | undefined): string | null => {
      if (!id) return null;
      if (id === me?.id) return me.full_name;
      return members?.find((m) => m.id === id)?.full_name ?? null;
    },
  };
}
