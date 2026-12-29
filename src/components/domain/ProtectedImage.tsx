import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { ImageOff } from 'lucide-react';
import { cn } from '@/lib/cn';

/**
 * Object URL for a protected file loaded as a Blob (banner image, original listing photo,
 * investment media…). Those routes need the bearer token, which `<img src>` cannot send
 * (Appendix C §14). The URL is revoked when the blob changes or the component unmounts.
 */
export function useBlobUrl(queryKey: readonly unknown[], load: (() => Promise<Blob>) | null) {
  const q = useQuery({
    queryKey: ['blob', ...queryKey],
    queryFn: () => load!(),
    enabled: load !== null,
    staleTime: Infinity,
    gcTime: 60_000,
    retry: false,
  });
  const [src, setSrc] = useState<string>();
  useEffect(() => {
    if (!q.data) { setSrc(undefined); return; }
    const url = URL.createObjectURL(q.data);
    setSrc(url);
    return () => URL.revokeObjectURL(url);
  }, [q.data]);
  return { src, loading: q.isLoading, failed: q.isError };
}

/** An image behind the bearer token, with shimmer while loading and a placeholder on failure. Click opens it full size. */
export function ProtectedImage({ queryKey, load, alt, className, fit = 'cover' }: {
  queryKey: readonly unknown[]; load: (() => Promise<Blob>) | null; alt: string; className?: string; fit?: 'cover' | 'contain';
}) {
  const { t } = useTranslation();
  const { src, loading, failed } = useBlobUrl(queryKey, load);
  if (src) {
    return (
      <a href={src} target="_blank" rel="noreferrer" title={t('offices.openImage')} className={cn('block overflow-hidden bg-ink-100/50', className)}>
        <img src={src} alt={alt} className={cn('size-full', fit === 'cover' ? 'object-cover' : 'object-contain')} />
      </a>
    );
  }
  return (
    <div role="img" aria-label={alt} className={cn('grid place-items-center overflow-hidden bg-ink-100/60 text-ink-400', loading && 'animate-shimmer', className)}>
      {!loading && (failed ? <ImageOff className="size-5" aria-hidden /> : null)}
    </div>
  );
}
