import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Building2, ImageOff } from 'lucide-react';
import { api } from '@/api';
import { cn } from '@/lib/cn';

/**
 * An office image from a StaffOrganization `logo_url` / `cover_url` (DASHBOARD_API.md §11.8).
 * The staff routes need the bearer token, which `<img src>` cannot send, so the image is
 * fetched as a Blob and shown through an object URL that is revoked when it changes.
 * `version` (the office's profile_version) refetches the image after the office edits its profile.
 */
function useOfficeImage(url: string | null, version: number) {
  const q = useQuery({
    queryKey: ['office-image', url, version],
    queryFn: () => api.organizations.image(url!),
    enabled: url !== null,
    staleTime: Infinity,
    gcTime: 60_000,
    retry: false,
  });
  const [src, setSrc] = useState<string>();
  useEffect(() => {
    if (!q.data) { setSrc(undefined); return; }
    const objectUrl = URL.createObjectURL(q.data);
    setSrc(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [q.data]);
  return { src, loading: q.isLoading, failed: q.isError };
}

/** Logo or cover, with a labelled placeholder when there is none or it failed to load. */
export function OfficeImage({ kind, url, version, name, className }: {
  kind: 'logo' | 'cover'; url: string | null; version: number; name: string; className?: string;
}) {
  const { t } = useTranslation();
  const { src, loading, failed } = useOfficeImage(url, version);
  const alt = t(kind === 'logo' ? 'offices.logoAlt' : 'offices.coverAlt', { name });

  if (src) {
    return (
      <a href={src} target="_blank" rel="noreferrer" title={t('offices.openImage')} className={cn('block overflow-hidden bg-surface', className)}>
        <img src={src} alt={alt} className="size-full object-cover" />
      </a>
    );
  }

  const missing = failed ? t('offices.imageFailed') : t(kind === 'logo' ? 'offices.noLogo' : 'offices.noCover');
  return (
    // Opaque base with the tint (and its shimmer) on a child stacked in the same grid cell: the logo
    // tile sits over the cover and must not show it through. No position class here, so the
    // caller's `absolute` placement applies.
    <div role="img" aria-label={loading ? alt : missing} title={loading ? undefined : missing}
      className={cn('grid place-items-center overflow-hidden bg-surface text-ink-400 [&>*]:[grid-area:1/1]', className)}>
      <span aria-hidden className={cn('size-full place-self-stretch bg-ink-100/60', loading && 'animate-shimmer')} />
      {!loading && (kind === 'logo'
        ? (failed ? <ImageOff className="size-1/3" aria-hidden /> : <Building2 className="size-1/3" aria-hidden />)
        : <span className="inline-flex items-center gap-1.5 px-3 text-center text-xs">{failed && <ImageOff className="size-3.5 shrink-0" aria-hidden />}{missing}</span>)}
    </div>
  );
}
