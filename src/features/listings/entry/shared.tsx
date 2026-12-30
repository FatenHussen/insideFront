import type { ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { api } from '@/api';
import { ApiError } from '@/api/errors';
import type { PublisherType } from '@/api/modules/listingEntry';
import type { StaffListing } from '@/api/modules/moderation';
import type { PublicCatalogResource } from '@/domain/types';
import { FormError } from '@/components/ui/Form';
import { recordName } from '@/features/settings/catalog/shared';
import type { SchemaAttribute, Step } from './draft';

export interface StepProps {
  listing: StaffListing;
  go: (step: Step) => void;
}

/** Puts a listing returned by the API in the cache, and marks the lists stale. */
export function useStoreListing() {
  const qc = useQueryClient();
  return (listing: StaffListing) => {
    qc.setQueryData(['listings', listing.id], listing);
    void qc.invalidateQueries({ queryKey: ['listings'], predicate: (q) => q.queryKey[1] !== listing.id });
  };
}

/** Active catalog rows, from the same cache as features/lookups.ts. */
export const useCatalogList = (resource: PublicCatalogResource) =>
  useQuery({ queryKey: ['catalog', resource], queryFn: () => api.catalog.list(resource), staleTime: 30 * 60_000 });

/** The active attributes of a property type, with their active options, in form order. */
export function useTypeAttributes(propertyTypeId: string) {
  const q = useQuery({
    queryKey: ['listing-entry', 'attributes', propertyTypeId],
    queryFn: () => api.settings.propertyTypeSchema(propertyTypeId),
    enabled: !!propertyTypeId,
    staleTime: 60_000,
  });
  const attributes: SchemaAttribute[] = (q.data?.attributes ?? [])
    .filter((a) => a.is_active)
    .map((a) => ({ ...a, options: a.options.filter((o) => o.is_active) }));
  return { q, attributes };
}

/** Label of a field named by the form or by LISTING_INCOMPLETE. */
export function useFieldLabel(attributes: readonly SchemaAttribute[]) {
  const { t, i18n } = useTranslation();
  return (field: string): string => {
    if (field === 'images') return t('listingEntry.review.missingImages');
    if (field.startsWith('attributes.')) {
      const a = attributes.find((x) => x.id === field.slice('attributes.'.length));
      return a ? recordName(a, i18n.language) : t('review.fields.attributes');
    }
    return t(`review.fields.${field}`, { defaultValue: field });
  };
}

/** FormError, with the publisher's limit and the reason an office may not publish spelled out. */
export function EntryError({ error, publisher, except }: { error: unknown; publisher: PublisherType; except?: string[] }) {
  const { t } = useTranslation();
  let text: ReactNode = null;
  if (error instanceof ApiError) {
    const { code, details, status } = error;
    if (code === 'LISTING_LIMIT_REACHED' && typeof details.limit === 'number') {
      text = t(publisher === 'owner' ? 'listingEntry.errors.limitOwner' : 'listingEntry.errors.limitOffice', { limit: details.limit });
    } else if (code === 'OFFICE_NOT_ENTITLED') {
      const reason = ['office_not_verified', 'no_package', 'no_office'].find((r) => r === details.reason) ?? 'no_package';
      text = t(`listingEntry.errors.${reason}`);
    } else if (status === 404) text = t('listingEntry.notStaff');
  }
  return text ? <p role="alert" className="text-xs text-red-700">{text}</p> : <FormError error={error} except={except} />;
}
