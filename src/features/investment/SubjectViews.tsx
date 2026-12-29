import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { BadgeCheck } from 'lucide-react';
import { api } from '@/api';
import type {
  CompletionUpdate, Disclaimer, InvestmentOpportunity, InvestmentProject, MediaItem, ProgressUpdate, ProjectUnit,
} from '@/api/modules/investments';
import { Badge } from '@/components/ui/Badge';
import { GUTTER, Prop, Section, SectionHeader } from '@/components/ui/Section';
import { fmtAmount, fmtDate, fmtDateTime, fmtNumber } from '@/lib/format';
import { cn } from '@/lib/cn';
import { FileGallery, InvestmentBadge, useEnumLabel, useLocalText, type FileLike } from './investmentUi';

/** A date shown at the precision the publisher chose («الربع الرابع 2028», «حزيران 2027»). */
export function useFmtPrecise() {
  const { t, i18n } = useTranslation();
  return (date: string | null | undefined, precision?: string | null) => {
    if (!date) return '—';
    const d = new Date(`${date}T00:00:00`);
    const locale = i18n.language === 'en' ? 'en-US' : 'ar-SY-u-nu-latn';
    if (precision === 'year') return String(d.getFullYear());
    if (precision === 'quarter') return t('investments.quarter', { q: Math.floor(d.getMonth() / 3) + 1, y: d.getFullYear() });
    if (precision === 'month') return new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' }).format(d);
    return fmtDate(d.toISOString());
  };
}

function Block({ title, children, aside }: { title: string; children: ReactNode; aside?: ReactNode }) {
  return (
    <Section>
      <SectionHeader title={title} aside={aside} />
      <div className={cn('pb-6', GUTTER)}>{children}</div>
    </Section>
  );
}

function Text({ children }: { children: string | null | undefined }) {
  return children ? <p className="whitespace-pre-line text-[13.5px] leading-relaxed text-ink-800">{children}</p> : <p className="text-[13px] text-ink-500">—</p>;
}

function Publisher({ publisher }: { publisher: InvestmentProject['publisher'] | InvestmentOpportunity['publisher'] }) {
  const { t } = useTranslation();
  if (!publisher) return <>—</>;
  return (
    <span className="inline-flex items-center gap-1.5">
      <bdi>{publisher.name ?? '—'}</bdi>
      {publisher.verified && <BadgeCheck className="size-4 text-brand-600" aria-label={t('investments.fields.verified')} />}
    </span>
  );
}

function DisclaimerBlock({ disclaimer }: { disclaimer: Disclaimer | null | undefined }) {
  const { t } = useTranslation();
  const text = useLocalText();
  return (
    <Block title={t('investments.sections.disclaimer')}>
      {disclaimer ? (
        <div className="space-y-1">
          <p className="text-xs text-ink-500">{t('investments.disclaimerVersion', { n: disclaimer.version_number })} · {fmtDateTime(disclaimer.published_at)}</p>
          <Text>{text(disclaimer.body)}</Text>
        </div>
      ) : <p className="text-[13px] text-amber-700">{t('investments.disclaimerNone')}</p>}
    </Block>
  );
}

const toFile = (m: MediaItem): FileLike => ({ id: m.id, mime_type: m.mime_type });

/** A progress update with its images; `highlight` marks the one under review. */
export function ProgressUpdateCard({ projectId, update, highlight }: { projectId: string; update: ProgressUpdate; highlight?: boolean }) {
  const { t } = useTranslation();
  return (
    <div className={cn('space-y-2 rounded-xl border p-4', highlight ? 'border-brand-500/50 bg-brand-50/40' : 'border-line')}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[14px] font-semibold text-ink-950">
          <bdi dir="ltr" className="num">{update.previous_percentage ?? 0}% → {update.percentage}%</bdi>
          {update.is_decrease && <Badge tone="red" className="ms-2">{t('investments.decreaseBadge')}</Badge>}
        </p>
        <span className="flex items-center gap-2 text-xs text-ink-500">
          {update.status && <InvestmentBadge status={update.status} />}
          {update.submitted_at && fmtDateTime(update.submitted_at)}
        </span>
      </div>
      {update.note && <Text>{update.note}</Text>}
      {update.decrease_reason && <p className="text-[13px] text-red-700">{t('investments.fields.decreaseReason')}: {update.decrease_reason}</p>}
      {update.decision_reason && <p className="text-[13px] text-ink-600">{t('investments.decisionReasonLabel')}: {update.decision_reason}</p>}
      <FileGallery files={update.images.map(toFile)} scope={['investment-project', projectId]} load={(id) => api.investments.projectMedia(projectId, id)} />
    </div>
  );
}

/** Everything a reviewer or staff member needs about a project (§30 Project, staff view). */
export function ProjectView({ project: p, highlightUpdateId, unitAction, mediaExtra }: {
  project: InvestmentProject;
  highlightUpdateId?: string;
  /** Extra control per unit (availability of an INSIDE project). */
  unitAction?: (unit: ProjectUnit) => ReactNode;
  /** Extra control per media file (delete on an INSIDE draft). */
  mediaExtra?: (file: FileLike) => ReactNode;
}) {
  const { t } = useTranslation();
  const label = useEnumLabel();
  const text = useLocalText();
  const precise = useFmtPrecise();
  const loc = p.location;
  const place = [loc?.neighborhood ? text(loc.neighborhood.name) : null, loc?.region ? text(loc.region.name) : null, loc?.governorate && loc.governorate.id !== loc.region?.id ? text(loc.governorate.name) : null]
    .filter(Boolean).join('، ');
  const updates = p.progress_updates ?? p.timeline ?? [];
  const highlighted = highlightUpdateId ? updates.find((u) => u.id === highlightUpdateId) : undefined;
  const media = p.media ?? { current_state: [], renders: [], plans: [] };
  const mediaScope = ['investment-project', p.id];
  const loadMedia = (id: string) => api.investments.projectMedia(p.id, id);

  return (
    <>
      {highlighted && (
        <Block title={t('investments.progressUnderReview')}>
          <ProgressUpdateCard projectId={p.id} update={highlighted} highlight />
        </Block>
      )}
      <Section>
        <dl className={cn('grid gap-x-10 py-4 lg:grid-cols-2', GUTTER)}>
          <div>
            {p.reference && <Prop label={t('investments.reference')}><bdi className="num">{p.reference}</bdi></Prop>}
            <Prop label={t('investments.cols.publisher')}><Publisher publisher={p.publisher} /></Prop>
            {p.publisher?.contact_number && <Prop label={t('investments.fields.contact')}><bdi dir="ltr" className="num">{p.publisher.contact_number}</bdi></Prop>}
            <Prop label={t('ui.status')}><InvestmentBadge status={p.status} /></Prop>
            {p.submission_version ? <Prop label={t('investments.fields.submissionVersion')}>{p.submission_version}</Prop> : null}
            {p.submitted_at && <Prop label={t('investments.cols.submitted')}>{fmtDateTime(p.submitted_at)}</Prop>}
            <Prop label={t('investments.cols.published')}>{p.published_at ? fmtDateTime(p.published_at) : '—'}</Prop>
            {p.last_decision_reason && <Prop label={t('investments.fields.lastDecision')}>{p.last_decision_reason}</Prop>}
            {p.views_count !== undefined && <Prop label={t('investments.views')}>{fmtNumber(p.views_count)}</Prop>}
          </div>
          <div>
            <Prop label={t('investments.sections.location')}>{place || '—'}{loc?.address_line && <span className="block text-xs text-ink-500">{loc.address_line}</span>}</Prop>
            <Prop label={t('investments.fields.construction')}>{label('construction', p.construction_status)}</Prop>
            <Prop label={t('investments.cols.completion')}><span className="num">{p.completion_percentage}%</span>
              {p.progress_updated_at && <span className="ms-2 text-xs text-ink-500">{fmtDate(p.progress_updated_at)}</span>}</Prop>
            <Prop label={t('investments.fields.deliveryDate')}>{precise(p.delivery_date, p.delivery_precision)}</Prop>
            <Prop label={t('investments.fields.paymentMethod')}>{label('payment', p.payment_method)}</Prop>
            <Prop label={t('investments.sections.units')}>
              <span className="num">{t('investments.unitsSummary', { total: p.units_count ?? p.units?.length ?? 0, available: p.available_units_count ?? 0 })}</span>
            </Prop>
            <Prop label={t('investments.fields.startingPrice')}>{p.starting_price ? fmtAmount(p.starting_price.amount, p.starting_price.currency) : '—'}</Prop>
            {(p.price_ranges ?? []).map((r) => (
              <Prop key={r.currency} label={t('investments.priceRange', { currency: r.currency })}>
                <span className="num">{fmtAmount(r.min_price, r.currency)} – {fmtAmount(r.max_price, r.currency)}</span>
              </Prop>
            ))}
          </div>
        </dl>
      </Section>

      <Block title={t('investments.fields.description')}><Text>{p.description}</Text></Block>
      {p.current_status_note && <Block title={t('investments.fields.statusNote')}><Text>{p.current_status_note}</Text></Block>}

      <Block title={t('investments.sections.units')}>
        {(p.units ?? []).length === 0 ? <p className="text-[13px] text-ink-500">{t('investments.noUnits')}</p> : (
          <div className="overflow-x-auto rounded-lg border border-line">
            <table className="w-full text-[13px]">
              <thead className="border-b border-line bg-paper text-xs text-ink-500">
                <tr>
                  <th className="px-3 py-2 text-start font-medium">{t('investments.fields.unitCode')}</th>
                  <th className="px-3 py-2 text-start font-medium">{t('investments.fields.details')}</th>
                  <th className="px-3 py-2 text-start font-medium">{t('investments.fields.rooms')}</th>
                  <th className="px-3 py-2 text-start font-medium">{t('investments.fields.area')}</th>
                  <th className="px-3 py-2 text-start font-medium">{t('investments.fields.price')}</th>
                  <th className="px-3 py-2 text-start font-medium">{t('investments.fields.availability')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {(p.units ?? []).map((u) => (
                  <tr key={u.id}>
                    <td className="num px-3 py-2">{u.unit_code ?? '—'}</td>
                    <td className="px-3 py-2">{u.details}{u.property_type && <span className="block text-xs text-ink-500">{text(u.property_type.name)}</span>}</td>
                    <td className="num px-3 py-2">{u.rooms ?? '—'}</td>
                    <td className="num px-3 py-2">{u.area_sqm} {t('investments.sqm')}</td>
                    <td className="num px-3 py-2">{fmtAmount(u.price.amount, u.price.currency)}</td>
                    <td className="px-3 py-2">{unitAction ? unitAction(u) : <InvestmentBadge status={u.availability} />}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Block>

      <Block title={t('investments.sections.media')}>
        <div className="space-y-5">
          {(['current_state', 'renders', 'plans'] as const).map((group) => (
            <div key={group} className="space-y-2">
              <h3 className="text-[13px] font-medium text-ink-700">{t(`investments.mediaGroups.${group}`)}</h3>
              <FileGallery files={media[group].map(toFile)} scope={mediaScope} load={loadMedia} empty={t('investments.noMedia')} renderExtra={mediaExtra} />
            </div>
          ))}
        </div>
      </Block>

      <Block title={t('investments.sections.progress')}>
        {updates.length === 0 ? <p className="text-[13px] text-ink-500">{t('investments.noUpdates')}</p> : (
          <div className="space-y-3">
            {updates.map((u) => <ProgressUpdateCard key={u.id} projectId={p.id} update={u} highlight={u.id === highlightUpdateId} />)}
          </div>
        )}
      </Block>

      <DisclaimerBlock disclaimer={p.disclaimer} />
    </>
  );
}

function CompletionUpdateCard({ update, highlight }: { update: CompletionUpdate; highlight?: boolean }) {
  const { t } = useTranslation();
  return (
    <div className={cn('space-y-2 rounded-xl border p-4', highlight ? 'border-brand-500/50 bg-brand-50/40' : 'border-line')}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[14px] font-semibold text-ink-950"><bdi dir="ltr" className="num">{update.previous_percentage ?? 0}% → {update.completion_percentage}%</bdi></p>
        <span className="flex items-center gap-2 text-xs text-ink-500"><InvestmentBadge status={update.status} />{fmtDateTime(update.submitted_at)}</span>
      </div>
      {update.note && <Text>{update.note}</Text>}
      {update.decision_reason && <p className="text-[13px] text-ink-600">{t('investments.decisionReasonLabel')}: {update.decision_reason}</p>}
    </div>
  );
}

/** Everything a reviewer or staff member needs about an opportunity (§30 Opportunity, staff view). */
export function OpportunityView({ opportunity: o, highlightUpdateId, fileExtra }: {
  opportunity: InvestmentOpportunity;
  highlightUpdateId?: string;
  fileExtra?: (file: FileLike) => ReactNode;
}) {
  const { t } = useTranslation();
  const label = useEnumLabel();
  const text = useLocalText();
  const precise = useFmtPrecise();
  const updates = o.completion_updates ?? [];
  const highlighted = highlightUpdateId ? updates.find((u) => u.id === highlightUpdateId) : undefined;
  const ret = o.expected_return;
  const files: FileLike[] = (o.files ?? []).map((f) => ({ id: f.id, mime_type: f.mime_type, original_name: f.original_name, size_bytes: f.size_bytes }));
  const visibility = (file: FileLike) => {
    const found = o.files?.find((f) => f.id === file.id);
    return (
      <>
        {found && <Badge tone={found.is_public ? 'green' : 'neutral'}>{found.is_public ? t('investments.publicBadge') : t('investments.privateBadge')}</Badge>}
        {fileExtra?.(file)}
      </>
    );
  };

  return (
    <>
      {highlighted && (
        <Block title={t('investments.progressUnderReview')}>
          <CompletionUpdateCard update={highlighted} highlight />
        </Block>
      )}
      <Section>
        <dl className={cn('grid gap-x-10 py-4 lg:grid-cols-2', GUTTER)}>
          <div>
            {o.reference && <Prop label={t('investments.reference')}><bdi className="num">{o.reference}</bdi></Prop>}
            <Prop label={t('investments.cols.kind')}>{label('oppKind', o.kind)}</Prop>
            {o.sector && <Prop label={t('investments.sector')}>{label('sectors', o.sector)}</Prop>}
            <Prop label={t('investments.cols.publisher')}><Publisher publisher={o.publisher} /></Prop>
            <Prop label={t('ui.status')}><InvestmentBadge status={o.status} /></Prop>
            {o.submission_version ? <Prop label={t('investments.fields.submissionVersion')}>{o.submission_version}</Prop> : null}
            {o.submitted_at && <Prop label={t('investments.cols.submitted')}>{fmtDateTime(o.submitted_at)}</Prop>}
            <Prop label={t('investments.cols.published')}>{o.published_at ? fmtDateTime(o.published_at) : '—'}</Prop>
            {o.last_decision_reason && <Prop label={t('investments.fields.lastDecision')}>{o.last_decision_reason}</Prop>}
            <Prop label={t('investments.cols.interests')}>{fmtNumber(o.interest_count ?? 0)}</Prop>
            {o.views_count !== undefined && <Prop label={t('investments.views')}>{fmtNumber(o.views_count)}</Prop>}
          </div>
          <div>
            <Prop label={t('investments.fields.region')}>{o.region ? text(o.region.name) : '—'}</Prop>
            <Prop label={t('investments.fields.totalCost')}>{o.total_cost ? fmtAmount(o.total_cost.amount, o.total_cost.currency) : '—'}</Prop>
            <Prop label={t('investments.fields.minimum')}>{o.minimum_participation ? fmtAmount(o.minimum_participation.amount, o.minimum_participation.currency) : '—'}</Prop>
            <Prop label={t('investments.fields.collectionCloses')}>
              {o.collection_closes_on ? fmtDate(`${o.collection_closes_on}T00:00:00`) : '—'}
              {o.is_open === false && <Badge tone="neutral" className="ms-2">{t('investments.closed')}</Badge>}
            </Prop>
            {o.close_reason && <Prop label={t('investments.closeReason')}>{o.close_reason}</Prop>}
            <Prop label={t('investments.fields.investmentStarts')}>{precise(o.investment_starts_on, o.investment_starts_precision)}</Prop>
            <Prop label={t('investments.fields.expectedReturn')}>
              {ret ? (
                <>
                  <span className="num">{ret.percentage}%{ret.max_percentage ? ` – ${ret.max_percentage}%` : ''}</span>
                  <span className="ms-2 text-xs text-ink-500">
                    {[ret.period ? label('returnPeriod', ret.period) : null, ret.is_estimated ? t('investments.fields.returnEstimated') : null].filter(Boolean).join(' · ')}
                  </span>
                  {ret.note && <span className="block text-xs text-ink-500">{ret.note}</span>}
                </>
              ) : '—'}
            </Prop>
            <Prop label={t('investments.fields.fundsReturn')}>{o.funds_return_on ? fmtDate(`${o.funds_return_on}T00:00:00`) : '—'}</Prop>
            {o.payback_months != null && <Prop label={t('investments.fields.payback')}>{t('investments.fields.months', { n: o.payback_months })}</Prop>}
            {o.completion_percentage !== undefined && <Prop label={t('investments.cols.completion')}><span className="num">{o.completion_percentage}%</span></Prop>}
          </div>
        </dl>
      </Section>

      <Block title={t('investments.fields.underlying')}><Text>{o.underlying_description}</Text></Block>
      <Block title={t('investments.sections.files')}>
        <FileGallery files={files} scope={['investment-opportunity', o.id]} load={(id) => api.investments.opportunityFile(o.id, id)}
          empty={t('investments.noMedia')} renderExtra={visibility} />
      </Block>
      {updates.length > 0 && (
        <Block title={t('investments.completionUpdates')}>
          <div className="space-y-3">{updates.map((u) => <CompletionUpdateCard key={u.id} update={u} highlight={u.id === highlightUpdateId} />)}</div>
        </Block>
      )}
      <DisclaimerBlock disclaimer={o.disclaimer} />
    </>
  );
}
