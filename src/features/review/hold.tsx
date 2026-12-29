import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { ExternalLink, Lock } from 'lucide-react';
import { api, ApiError } from '@/api';
import type { ClaimState } from '@/api/modules/moderation';
import { can } from '@/domain/rbac';
import { usePermissions } from '@/features/auth/sessionStore';
import { useStaffDirectory } from '@/features/lookups';
import { Badge } from '@/components/ui/Badge';
import { Banner } from '@/components/ui/Section';
import { Skeleton } from '@/components/ui/States';
import { fmtAmount, fmtDateTime } from '@/lib/format';

/** Re-claim every 10 minutes: the server hold lasts 15 (FR-ADM-01 م.ق-4). */
const RENEW_MS = 10 * 60_000;
/** Releases wait one tick so React StrictMode's mount/unmount/mount does not drop a fresh claim. */
const pending = new Map<string, ReturnType<typeof setTimeout>>();

/**
 * Holds an item (duplicate candidate, report, verification request) while it is open on
 * screen: claims it, renews the claim, and releases it when `id` changes or the view
 * unmounts. Call `done()` after a decision so the closed item is not released.
 */
export function useHold<T>(kind: string, id: string | null | undefined, enabled: boolean,
  claim: (id: string) => Promise<T>, release: (id: string) => Promise<unknown>) {
  const [decided, setDecided] = useState<string | null>(null);
  const q = useQuery({
    queryKey: ['hold', kind, id],
    queryFn: () => claim(id!),
    enabled: enabled && !!id && decided !== id,
    retry: false, staleTime: Infinity, gcTime: 0, refetchOnWindowFocus: false, refetchInterval: RENEW_MS,
  });
  const held = q.isSuccess && decided !== id;
  const heldRef = useRef(held);
  useEffect(() => { heldRef.current = held; }, [held]);
  const releaseRef = useRef(release);
  useEffect(() => { releaseRef.current = release; });

  useEffect(() => {
    if (!id) return;
    const key = `${kind}:${id}`;
    const scheduled = pending.get(key);
    if (scheduled) { clearTimeout(scheduled); pending.delete(key); }
    return () => {
      if (!heldRef.current) return;
      pending.set(key, setTimeout(() => {
        pending.delete(key);
        void releaseRef.current(id).catch(() => undefined);
      }, 0));
    };
  }, [kind, id]);

  const locked = q.error instanceof ApiError && q.error.code === 'REVIEW_TASK_LOCKED';
  return {
    query: q,
    held,
    locked,
    data: q.data,
    /** The decision closed the item: stop renewing, never release it. */
    done: () => { heldRef.current = false; if (id) setDecided(id); },
  };
}

/** One-line hold status: held by me, held by someone else, or read-only. */
export function HoldBanner({ hold, claim, closed, compact = true }: {
  hold: { held: boolean; locked: boolean; query: { isFetching: boolean; error: unknown } };
  /** The item's own claim fields (list row or detail). */
  claim?: Partial<ClaimState> | null;
  closed?: boolean;
  compact?: boolean;
}) {
  const { t } = useTranslation();
  const staff = useStaffDirectory();
  if (closed) return <Banner tone="sky" compact={compact} icon={<Lock />}>{t('review.closedItem')}</Banner>;
  const until = claim?.claim_expires_at ? fmtDateTime(claim.claim_expires_at) : '';
  if (hold.held) {
    return (
      <Banner tone="brand" compact={compact} icon={
        <span className="relative mt-[3px] flex size-2"><span className="absolute inset-0 animate-ping rounded-full bg-brand-500/50" /><span className="relative size-2 rounded-full bg-brand-500" /></span>
      }>{until ? t('moderation.review.youHoldUntil', { time: until }) : t('review.youHold')}</Banner>
    );
  }
  if (hold.locked || claim?.read_only) {
    const name = staff.name(claim?.claimed_by) ?? t('moderation.review.someone');
    return (
      <Banner tone="amber" compact={compact} icon={<Lock />}>
        {until ? t('moderation.review.claimedBy', { name, time: until }) : t('review.lockedReadOnly')}
      </Banner>
    );
  }
  if (hold.query.error) {
    return <Banner tone="amber" compact={compact} icon={<Lock />}>{hold.query.error instanceof ApiError ? hold.query.error.message : t('errors.UNKNOWN')}</Banner>;
  }
  if (hold.query.isFetching) return <Banner tone="sky" compact={compact} icon={<Lock />}>{t('review.claiming')}</Banner>;
  return null;
}

/** Compact card of a listing (GET /listings/{id}); falls back to the id without listings.view. */
export function ListingSummary({ id, label }: { id: string; label: string }) {
  const { t } = useTranslation();
  const allowed = can(usePermissions(), 'listings.view');
  const q = useQuery({ queryKey: ['listings', id], queryFn: () => api.moderation.listing(id), enabled: allowed, retry: false });
  const l = q.data;
  return (
    <div className="min-w-0 space-y-2 rounded-xl border border-line bg-surface p-4">
      <p className="text-xs font-medium text-ink-500">{label}</p>
      {q.isLoading ? (
        <div className="space-y-2"><Skeleton className="h-4 w-1/2" /><Skeleton className="h-3 w-2/3" /></div>
      ) : l ? (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <bdi className="num text-xs font-medium text-ink-500">{l.reference}</bdi>
            <Badge>{t(`moderation.status.${l.status}`, { defaultValue: l.status })}</Badge>
            <Badge tone={l.is_public ? 'green' : 'amber'} dot>{l.archived_at ? t('moderation.vis.archived') : l.is_public ? t('moderation.vis.public') : t('moderation.vis.hidden')}</Badge>
          </div>
          <p className="text-[14px] font-semibold text-ink-950">{l.title ?? '—'}</p>
          <p className="num text-[13px] text-ink-700">{l.price ? fmtAmount(l.price.amount, l.price.currency) : '—'} · {t(`moderation.publisherTypes.${l.publisher_type}`)}</p>
          {l.hidden_reasons.length > 0 && (
            <div className="flex flex-wrap gap-1">{l.hidden_reasons.map((r) => <Badge key={r} tone="amber">{t(`moderation.hiddenReasons.${r}`, { defaultValue: r })}</Badge>)}</div>
          )}
        </>
      ) : (
        <>
          <bdi className="num block break-all text-xs text-ink-700">{id}</bdi>
          {q.isError && <p className="text-xs text-ink-500">{t('moderation.review.listingUnavailable')}</p>}
        </>
      )}
      {allowed && (
        <Link to={`/listings/${id}`} target="_blank" className="inline-flex items-center gap-1 text-[13px] font-medium text-brand-700 hover:underline">
          <ExternalLink className="size-3.5" aria-hidden />{t('moderation.review.openListing')}
        </Link>
      )}
    </div>
  );
}

/** "12 min" style duration for review_seconds. */
export function fmtSeconds(s: number | null | undefined): string {
  if (s === null || s === undefined) return '—';
  if (s < 3600) return `${Math.max(1, Math.round(s / 60))} min`;
  if (s < 86_400) return `${Math.round(s / 360) / 10} h`;
  return `${Math.round(s / 8640) / 10} d`;
}
