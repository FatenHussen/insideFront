import { useTranslation } from 'react-i18next';
import type { ListingSummary, OrganizationSummary } from '@/api/modules/commerce';

const shortId = (id: string) => <bdi dir="ltr" title={id} className="font-mono text-[12.5px] text-ink-700">{id.slice(0, 8)}</bdi>;

/** Office name from the row's `organization` summary; the short ID when the server sends none (older server, deleted office). */
export function OrganizationCell({ id, organization }: { id: string; organization?: OrganizationSummary | null }) {
  if (!organization?.commercial_name) return shortId(id);
  return <bdi title={id} className="font-medium text-ink-900">{organization.commercial_name}</bdi>;
}

/** Listing reference and title in the current language; the short ID when the server sends no summary. */
export function ListingCell({ id, listing }: { id: string; listing?: ListingSummary | null }) {
  const { i18n } = useTranslation();
  if (!listing) return shortId(id);
  const title = i18n.language === 'en' ? listing.title_en ?? listing.title_ar : listing.title_ar ?? listing.title_en;
  return (
    <span title={id} className="inline-flex min-w-0 items-center gap-1.5">
      <bdi dir="ltr" className="num text-[12.5px] font-medium text-ink-700">{listing.reference}</bdi>
      {title && <bdi className="truncate text-ink-900">{title}</bdi>}
    </span>
  );
}
