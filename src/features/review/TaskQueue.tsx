import { useQueries, useQuery } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  Building2, CheckCircle2, ChevronLeft, Copy, Flag, GitCompare, Images, Lock, MapPin, Play, User,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { api } from '@/api';
import type { ReviewTask, ReviewTaskDetail, TaskQueue as Queue } from '@/domain/types';
import { useStaffDirectory } from '@/features/lookups';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { GUTTER, PaneFill } from '@/components/ui/Section';
import { Empty, ErrorState, Skeleton, SkeletonList } from '@/components/ui/States';
import { fmtMoney, fmtNumber, fmtRelative } from '@/lib/format';
import { cn } from '@/lib/cn';
import { Age, DecidedBanner, Kbd, SLA, num, photosInRange, shortId, slaOf, str, useDecidedFlash, useShortcuts, type Sla } from './shared';

/** One column template for every row, so prices and waits line up across the groups. */
const ROW = 'grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-6 gap-y-2 lg:grid-cols-[minmax(0,1fr)_130px_250px_130px_16px]';

const GROUPS: { sla: Sla; dot: string }[] = [
  { sla: 'breach', dot: 'bg-red-500' }, { sla: 'warn', dot: 'bg-amber-500' }, { sla: 'ok', dot: 'bg-ink-300' },
];

/** New and edited listings, oldest first, grouped by how close each one is to the wait limit. */
export function TaskQueue({ queue }: { queue: Queue }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const flash = useDecidedFlash();
  const list = useQuery({ queryKey: ['review', queue], queryFn: () => api.review.tasks(queue), refetchInterval: 30_000 });
  const items = list.data?.data ?? [];
  const first = items.find((i) => !i.read_only);

  // A queue row carries ids only. The review screen's own query supplies the title, price and
  // checks, and shares its cache, so opening a row is immediate.
  const details = useQueries({
    queries: items.map((i) => ({
      queryKey: ['review', 'task', i.id], queryFn: () => api.review.task(i.id), staleTime: 5 * 60_000, refetchOnWindowFocus: false,
    })),
  });

  const start = () => { if (first) navigate(`/review/${queue}/${first.id}`); };
  useShortcuts({ KeyJ: start });

  if (list.isPending) return <SkeletonList rows={7} />;
  if (list.isError) return <ErrorState error={list.error} onRetry={() => list.refetch()} />;
  if (items.length === 0) {
    return (
      <div className="flex flex-1 flex-col">
        <DecidedBanner flash={flash} />
        <PaneFill className="min-h-[420px]">
          <Empty icon={<CheckCircle2 />} message={t('review.queueClear')} description={t('review.queueClearHint')} />
        </PaneFill>
      </div>
    );
  }

  const total = list.data.meta.total;
  const rows = items.map((task, i) => ({ task, detail: details[i]?.data, loading: !!details[i]?.isPending }));

  return (
    <div className="flex flex-1 flex-col">
      <DecidedBanner flash={flash} />
      <div className={cn('flex flex-wrap items-center justify-between gap-x-8 gap-y-4 border-b border-line py-5', GUTTER)}>
        <div>
          <h2 className="num text-[17px] font-semibold text-ink-950">{t('review.list.waiting', { count: total })}</h2>
          <p className="mt-0.5 text-[13px] text-ink-500">{t('review.list.oldest', { time: fmtRelative(items[0]!.submitted_at) })}</p>
        </div>
        {first && (
          <Button variant="primary" aria-keyshortcuts="J" onClick={start}>
            <Play className="rtl:-scale-x-100" aria-hidden />{t('review.list.start')}<Kbd onBrand>J</Kbd>
          </Button>
        )}
      </div>

      {GROUPS.map(({ sla, dot }) => {
        const group = rows.filter((r) => slaOf(r.task.submitted_at) === sla);
        if (group.length === 0) return null;
        return (
          <section key={sla} aria-labelledby={`wait-${sla}`}>
            <div className={cn('flex min-h-10 flex-wrap items-center gap-x-2.5 border-b border-line bg-paper py-2', GUTTER)}>
              <span aria-hidden className={cn('size-2 rounded-full', dot)} />
              <h3 id={`wait-${sla}`} className="text-[13px] font-semibold text-ink-950">{t(`review.list.groups.${sla}`)}</h3>
              <span className="num text-[13px] text-ink-600">{fmtNumber(group.length)}</span>
              <span className="ms-auto text-xs text-ink-500">{t(`review.list.limits.${sla}`, SLA)}</span>
            </div>
            <ul className="divide-y divide-line border-b border-line">
              {group.map((r) => <Row key={r.task.id} {...r} />)}
            </ul>
          </section>
        );
      })}

      {total > items.length && (
        <p className={cn('num py-4 text-[13px] text-ink-500', GUTTER)}>{t('review.list.partial', { n: items.length, total })}</p>
      )}
    </div>
  );
}

function Row({ task, detail, loading }: { task: ReviewTask; detail?: ReviewTaskDetail; loading: boolean }) {
  const { t } = useTranslation();
  const p = detail?.submitted.payload ?? {};
  const price = num(p.price_amount);
  const area = num(p.area_sqm);
  const rooms = num(p.rooms);
  const owner = detail?.listing.publisher_type === 'owner';
  const title = str(p.title_ar) ?? str(p.title_en) ?? detail?.listing.reference ?? t('review.listingShort', { id: shortId(task.listing_id) });

  return (
    <li className={cn(ROW, 'group relative py-4 transition-colors hover:bg-paper has-[a:focus-visible]:bg-paper', GUTTER)}>
      <div className="min-w-0">
        {loading ? <Skeleton className="h-4 w-3/5" /> : (
          // The link covers the row, so the whole line is one target.
          <Link to={`/review/${task.queue}/${task.id}`} className="block truncate text-[14.5px] font-semibold text-ink-950 after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-brand-500">
            {title}
          </Link>
        )}
        {loading ? <Skeleton className="mt-2.5 h-3 w-2/5" /> : detail && (
          <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12.5px] text-ink-500 [&_svg]:size-3.5 [&_svg]:shrink-0 [&_svg]:text-ink-400">
            <bdi className="num">{detail.listing.reference}</bdi>
            <span className="inline-flex items-center gap-1.5">{owner ? <User aria-hidden /> : <Building2 aria-hidden />}{owner ? t('common.owner') : t('common.office')}</span>
            {str(p.address_line) && <span className="inline-flex min-w-0 items-center gap-1.5"><MapPin aria-hidden /><span className="line-clamp-1">{str(p.address_line)}</span></span>}
            {area !== undefined && <span className="num">{fmtNumber(area)} {t('review.area')}</span>}
            {rooms !== undefined && <span className="num">{t('review.list.rooms', { count: rooms })}</span>}
          </div>
        )}
      </div>

      <div className="num whitespace-nowrap text-end text-[14.5px] font-semibold text-ink-950">
        {loading ? <Skeleton className="ms-auto h-4 w-20" /> : price !== undefined ? <bdi>{fmtMoney(price, str(p.price_currency) ?? 'USD')}</bdi> : null}
      </div>

      <div className="flex min-w-0 flex-wrap items-center gap-1.5">
        {task.read_only && <LockedBy id={task.claimed_by} />}
        {loading ? <Skeleton className="h-5 w-28" /> : detail && <Notes detail={detail} quiet={task.read_only} />}
      </div>

      <div className="text-end text-xs"><Age iso={task.submitted_at} /></div>
      <ChevronLeft aria-hidden className="hidden size-4 text-ink-300 transition-colors group-hover:text-ink-700 lg:block ltr:rotate-180" />
    </li>
  );
}

function LockedBy({ id }: { id: string | null }) {
  const { t } = useTranslation();
  const name = useStaffDirectory().name(id);
  return <Badge tone="sky"><Lock className="size-3" aria-hidden />{name ? t('review.list.lockedBy', { name }) : t('review.lockedByOther')}</Badge>;
}

/** What to look at first: the same checks as the review screen, only the ones that failed. */
function Notes({ detail, quiet }: { detail: ReviewTaskDetail; quiet: boolean }) {
  const { t } = useTranslation();
  const photos = detail.submitted.images.length;
  const changed = detail.changes ? Object.keys(detail.changes).length : 0;
  const duplicate = detail.duplicates[0];
  const notes: ReactNode[] = [];
  if (detail.open_reports > 0) notes.push(<Badge key="r" tone="red"><Flag className="size-3" aria-hidden />{t('review.list.reports', { count: detail.open_reports })}</Badge>);
  if (duplicate) notes.push(<Badge key="d" tone="amber"><Copy className="size-3" aria-hidden />{t('review.list.duplicate', { n: Math.round(Number(duplicate.score) * 100) })}</Badge>);
  if (!photosInRange(photos)) notes.push(<Badge key="p" tone="amber"><Images className="size-3" aria-hidden />{t('review.list.photos', { count: photos })}</Badge>);
  if (changed > 0) notes.push(<Badge key="c"><GitCompare className="size-3" aria-hidden />{t('review.changedFields', { n: changed })}</Badge>);
  if (notes.length > 0) return <>{notes}</>;
  return quiet ? null : <span className="text-[12.5px] text-ink-500">{t('review.list.clean')}</span>;
}
