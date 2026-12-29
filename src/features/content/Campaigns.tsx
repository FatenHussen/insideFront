import { useId, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { BellRing, Loader2, Plus, Send, Trash2, Users } from 'lucide-react';
import { api, ApiError } from '@/api';
import {
  AUDIENCE_ACCOUNT_TYPES, AUDIENCE_LANGUAGES, AUDIENCE_LIMITS, CAMPAIGN_CATEGORIES, CAMPAIGN_SCREENS, CAMPAIGN_STATUSES, campaignDeletable,
  type Campaign, type CampaignAudience, type CampaignCategory, type CampaignScreen, type CampaignStatus,
} from '@/api/modules/content';
import type { CatalogItem, PublicCatalogResource } from '@/domain/types';
import { can } from '@/domain/rbac';
import { usePermissions } from '@/features/auth/sessionStore';
import { useCatalogNames } from '@/features/lookups';
import { PageHeader } from '@/components/ui/PageHeader';
import { Segmented } from '@/components/ui/Tabs';
import { FilterBar, FilterSelect } from '@/components/ui/Filters';
import { DataTable } from '@/components/ui/DataTable';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Dialog, Field } from '@/components/ui/Dialog';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { errorFor, FormError, FormGrid, Select, TextArea, TextInput } from '@/components/ui/Form';
import { GUTTER, Prop, Section, SectionHeader } from '@/components/ui/Section';
import { ErrorState, Loading } from '@/components/ui/States';
import { fmtDateTime, fmtNumber, localName } from '@/lib/format';
import { cn } from '@/lib/cn';
import { campaignDraftOf, campaignPayload, cleanAudience, emptyCampaignDraft, type CampaignDraft } from './campaignForm';
import { fromLocalInput, localInputFromNow } from './datetime';
import {
  BackLink, campaignTone, CheckChips, CheckList, ContentTabs, FieldGroup, LANGS, langLabel, langProps, SelectionCount, useDebounced,
  type CheckListItem,
} from './kit';
import { TargetPicker } from './TargetPicker';

const QUERY_KEY = ['campaigns'];
const FIELDS = ['category', 'title_ar', 'title_en', 'body_ar', 'body_en', 'audience', 'deep_link'];
const UUID_PATTERN = '[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}';

/** Targeted customer notifications (§26.1), newest first. */
export function Campaigns() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const canManage = can(usePermissions(), 'campaigns.manage');
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<CampaignStatus | ''>('');
  const [creating, setCreating] = useState(false);
  const q = useQuery({
    queryKey: [...QUERY_KEY, { page, status }],
    queryFn: () => api.content.campaigns({ page, status: status || undefined }),
    placeholderData: keepPreviousData,
  });
  return (
    <>
      <PageHeader icon={BellRing} title={t('content.tabs.campaigns')} subtitle={t('content.campaigns.subtitle')} tabs={<ContentTabs />}
        actions={canManage ? <Button size="sm" variant="primary" onClick={() => setCreating(true)}><Plus />{t('content.campaigns.create')}</Button> : undefined} />
      <FilterBar>
        <FilterSelect label={t('ui.status')} value={status} onChange={(v) => { setStatus(v); setPage(1); }}
          options={CAMPAIGN_STATUSES.map((s) => ({ value: s, label: t(`content.campaigns.status.${s}`) }))} />
      </FilterBar>
      <DataTable query={q} rowKey={(r) => r.id} onPage={setPage} onRowClick={(r) => navigate(`/content/campaigns/${r.id}`)} empty={t('ui.noResults')}
        columns={[
          { key: 'title', header: t('content.cols.title'), cell: (r) => <span className="font-medium text-ink-950">{r.title.ar}</span> },
          { key: 'cat', header: t('content.category'), cell: (r) => t(`content.campaigns.categories.${r.category}`) },
          { key: 'status', header: t('ui.status'), cell: (r) => <Badge dot tone={campaignTone[r.status]}>{t(`content.campaigns.status.${r.status}`)}</Badge> },
          {
            key: 'when', header: t('content.cols.date'), className: 'hidden md:table-cell',
            cell: (r) => fmtDateTime(r.sent_at ?? r.scheduled_at ?? r.created_at),
          },
          { key: 'n', header: t('content.campaigns.stats.delivered'), className: 'w-28', cell: (r) => <span className="num">{fmtNumber(r.statistics.delivered)}</span> },
        ]} />
      {creating && <CampaignEditor onClose={() => setCreating(false)} onSaved={(c) => navigate(`/content/campaigns/${c.id}`)} />}
    </>
  );
}

/** One campaign: content, audience and statistics; a draft can be edited, sent now or scheduled; draft or scheduled can be cancelled. */
export function CampaignDetail({ id }: { id: string }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const permissions = usePermissions();
  const q = useQuery({ queryKey: [...QUERY_KEY, id], queryFn: () => api.content.campaign(id) });
  const navigate = useNavigate();
  const [dialog, setDialog] = useState<'edit' | 'send' | 'cancel' | 'delete' | null>(null);
  const close = () => setDialog(null);
  const cancel = useMutation({
    mutationFn: () => api.content.cancelCampaign(id),
    onSuccess: (next) => { qc.setQueryData([...QUERY_KEY, id], next); void qc.invalidateQueries({ queryKey: QUERY_KEY }); close(); },
  });
  const remove = useMutation({
    mutationFn: () => api.content.deleteCampaign(id),
    onSuccess: () => {
      qc.removeQueries({ queryKey: [...QUERY_KEY, id] });
      void qc.invalidateQueries({ queryKey: QUERY_KEY });
      navigate('/content/campaigns', { replace: true });
    },
  });
  if (q.isPending) return <Loading />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  const row = q.data;
  const draft = row.status === 'draft';
  const canManage = can(permissions, 'campaigns.manage');
  const canSend = can(permissions, 'campaigns.send');
  const reported = row.status === 'sent' || row.status === 'sending';

  return (
    <>
      <PageHeader icon={BellRing} title={row.title.ar} subtitle={t(`content.campaigns.categories.${row.category}`)}
        meta={<Badge dot tone={campaignTone[row.status]}>{t(`content.campaigns.status.${row.status}`)}</Badge>}
        actions={
          <>
            {(draft || row.status === 'scheduled') && canManage && (
              <Button size="sm" variant="danger" onClick={() => setDialog('cancel')}>{t('content.cancel')}</Button>
            )}
            {campaignDeletable(row) && canManage && (
              <Button size="sm" variant="ghost" onClick={() => setDialog('delete')}><Trash2 />{t('ui.delete')}</Button>
            )}
            {draft && canManage && <Button size="sm" onClick={() => setDialog('edit')}>{t('ui.edit')}</Button>}
            {draft && canSend && <Button size="sm" variant="primary" onClick={() => setDialog('send')}><Send />{t('content.send')}</Button>}
          </>
        } />
      <dl className={cn('grid gap-x-8 py-5 sm:grid-cols-2', GUTTER)}>
        <Prop label={t('content.category')}>{t(`content.campaigns.categories.${row.category}`)}</Prop>
        <Prop label={t('content.campaigns.deepLink.title')}><DeepLinkText link={row.deep_link} /></Prop>
        <Prop label={t('ui.createdAt')}>{fmtDateTime(row.created_at)}</Prop>
        {row.scheduled_at && <Prop label={t('content.campaigns.scheduledAt')}>{fmtDateTime(row.scheduled_at)}</Prop>}
        {row.sent_at && <Prop label={t('content.campaigns.sentAt')}>{fmtDateTime(row.sent_at)}</Prop>}
        {row.cancelled_at && <Prop label={t('content.campaigns.cancelledAt')}>{fmtDateTime(row.cancelled_at)}</Prop>}
      </dl>

      {reported && (
        <Section>
          <SectionHeader icon={<Users />} title={t('content.campaigns.statistics')} />
          <dl className={cn('grid grid-cols-2 gap-y-4 pb-6 sm:grid-cols-4', GUTTER)}>
            {(['delivered', 'opened', 'skipped', 'recipients'] as const).map((k) => (
              <div key={k} className="border-s border-line ps-4 first:border-s-0 first:ps-0">
                <dt className="text-xs text-ink-500">{t(`content.campaigns.stats.${k}`)}</dt>
                <dd className="num mt-1 text-[22px] font-semibold text-ink-950">{fmtNumber(row.statistics[k])}</dd>
              </div>
            ))}
          </dl>
        </Section>
      )}

      <Section>
        <SectionHeader icon={<BellRing />} title={t('content.campaigns.content')} />
        <div className={cn('grid gap-6 pb-6 sm:grid-cols-2', GUTTER)}>
          {LANGS.map((l) => (
            <div key={l} {...langProps(l)} className="min-w-0 rounded-xl border border-line bg-paper/60 p-4">
              <p className="text-[11px] font-medium text-ink-500">{t(`content.screens.lang.${l}`)}</p>
              <p className="mt-1.5 font-semibold text-ink-950">{row.title[l]}</p>
              <p className="mt-1 whitespace-pre-wrap text-[13.5px] leading-6 text-ink-700">{row.body[l]}</p>
            </div>
          ))}
        </div>
      </Section>

      <Section>
        <SectionHeader icon={<Users />} title={t('content.campaigns.audience.title')} />
        <div className={cn('pb-6', GUTTER)}><AudienceSummary category={row.category} audience={row.audience ?? {}} /></div>
      </Section>
      <BackLink to="/content/campaigns" />

      {dialog === 'edit' && <CampaignEditor campaign={row} onClose={close} />}
      {dialog === 'send' && <SendDialog campaign={row} canPreview={canManage} onClose={close} />}
      <ConfirmDialog open={dialog === 'cancel'} onClose={close} danger title={t('content.campaigns.cancelTitle')}
        description={t('content.campaigns.cancelHint')} confirmLabel={t('content.cancel')}
        loading={cancel.isPending} error={cancel.error} onConfirm={() => cancel.mutate()} />
      <ConfirmDialog open={dialog === 'delete'} onClose={close} danger title={t('content.campaigns.deleteTitle')}
        description={t('content.campaigns.deleteHint')} confirmLabel={t('ui.delete')}
        loading={remove.isPending} error={remove.error} onConfirm={() => remove.mutate()} />
    </>
  );
}

function DeepLinkText({ link }: { link: Campaign['deep_link'] }) {
  const { t } = useTranslation();
  if (!link) return <span className="text-ink-500">{t('content.campaigns.deepLink.none')}</span>;
  return (
    <span className="inline-flex flex-col items-end">
      <span>{t(`content.campaigns.screens.${link.screen}`)}</span>
      {link.target_id && <bdi className="num text-xs text-ink-500">{link.target_id}</bdi>}
    </span>
  );
}

/** The criteria in words; names come from the public catalog. */
function AudienceSummary({ category, audience }: { category: CampaignCategory; audience: CampaignAudience }) {
  const { t } = useTranslation();
  const catalog = useCatalogNames();
  const clean = cleanAudience(audience);
  const names = (ids: string[] | undefined) => ids?.map((id) => catalog.name(id) ?? id).join(t('common.comma'));
  const rows: [string, string | undefined][] = [
    [t('content.campaigns.audience.accountTypes'), clean.account_types?.map((v) => t(`content.campaigns.accountTypes.${v}`)).join(t('common.comma'))],
    [t('content.campaigns.audience.languages'), clean.languages?.map((v) => t(`content.campaigns.languages.${v}`)).join(t('common.comma'))],
    [t('content.campaigns.audience.regions'), names(clean.region_ids)],
    [t('content.campaigns.audience.purposes'), names(clean.purpose_ids)],
    [t('content.campaigns.audience.propertyTypes'), names(clean.property_type_ids)],
  ];
  const set = rows.filter((r): r is [string, string] => !!r[1]);
  return (
    <div className="space-y-2 text-[13.5px]">
      <p className="text-ink-700">{t(`content.campaigns.categoryHint.${category}`)}</p>
      {set.length === 0 ? <p className="font-medium text-ink-950">{t('content.campaigns.audience.everyone')}</p> : (
        <dl>{set.map(([label, value]) => <Prop key={label} label={label}>{value}</Prop>)}</dl>
      )}
    </div>
  );
}

/** Recipients this category and audience reach now (§26.5), refreshed shortly after each change. */
function AudiencePreview({ category, audience }: { category: CampaignCategory; audience: CampaignAudience }) {
  const { t } = useTranslation();
  const settled = useDebounced(JSON.stringify({ category, audience: cleanAudience(audience) }), 400);
  const q = useQuery({
    queryKey: ['campaign-preview', settled],
    queryFn: () => api.content.previewCampaign(JSON.parse(settled) as { category: CampaignCategory; audience: CampaignAudience }),
    placeholderData: keepPreviousData,
    staleTime: 30_000,
  });
  return (
    <div role="status" aria-live="polite" className="flex items-center gap-3 rounded-xl border border-brand-500/25 bg-brand-50 px-4 py-3">
      <Users className="size-5 shrink-0 text-brand-700" aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="text-xs text-ink-700">{t('content.campaigns.preview.label')}</p>
        {q.isError ? <FormError error={q.error} /> : (
          <p className="num text-[18px] font-semibold text-ink-950">
            {q.data ? t('content.campaigns.preview.count', { n: fmtNumber(q.data.recipients_count) }) : '…'}
          </p>
        )}
        <p className="text-xs text-ink-500">{t('content.campaigns.preview.hint')}</p>
      </div>
      {(q.isFetching || settled !== JSON.stringify({ category, audience: cleanAudience(audience) })) && (
        <Loader2 className="size-4 shrink-0 animate-spin text-brand-600" aria-label={t('content.campaigns.preview.loading')} />
      )}
    </div>
  );
}

const LONG = 30 * 60_000;
const useCatalogList = (resource: PublicCatalogResource) =>
  useQuery({ queryKey: ['catalog', resource], queryFn: () => api.catalog.list(resource), staleTime: LONG });

/** Regions as a tree: each governorate followed by its areas. */
function regionItems(regions: CatalogItem[]): CheckListItem[] {
  const ids = new Set(regions.map((r) => r.id));
  const children = new Map<string, CatalogItem[]>();
  for (const r of regions) {
    if (r.parent_id && ids.has(r.parent_id)) children.set(r.parent_id, [...(children.get(r.parent_id) ?? []), r]);
  }
  const out: CheckListItem[] = [];
  const walk = (r: CatalogItem, depth: number) => {
    out.push({ id: r.id, label: localName(r), depth });
    for (const c of children.get(r.id) ?? []) walk(c, depth + 1);
  };
  for (const r of regions) if (!r.parent_id || !ids.has(r.parent_id)) walk(r, 0);
  return out;
}

/** Create a draft (§26.3) or edit one (§26.4), with a live audience size. */
function CampaignEditor({ campaign, onClose, onSaved }: { campaign?: Campaign; onClose: () => void; onSaved?: (c: Campaign) => void }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const formId = useId();
  const [draft, setDraft] = useState<CampaignDraft>(() => (campaign ? campaignDraftOf(campaign) : emptyCampaignDraft()));
  const regions = useCatalogList('regions');
  const purposes = useCatalogList('property-purposes');
  const types = useCatalogList('property-types');

  const save = useMutation({
    mutationFn: () => {
      const body = campaignPayload(draft);
      return campaign ? api.content.updateCampaign(campaign.id, body) : api.content.createCampaign(body);
    },
    onSuccess: (saved) => {
      qc.setQueryData([...QUERY_KEY, saved.id], saved);
      void qc.invalidateQueries({ queryKey: QUERY_KEY });
      if (onSaved) onSaved(saved);
      else onClose();
    },
  });
  const set = <K extends keyof CampaignDraft>(key: K, value: CampaignDraft[K]) => { save.reset(); setDraft((d) => ({ ...d, [key]: value })); };
  const setAudience = <K extends keyof CampaignAudience>(key: K, value: CampaignAudience[K]) => set('audience', { ...draft.audience, [key]: value });
  const err = (...fields: string[]) => errorFor(save.error, ...fields);
  /** A 422 on exactly this key (not on its nested ones, which have their own place). */
  const exact = (field: string) => (save.error instanceof ApiError ? save.error.field(field) : undefined);
  const flat = (items: CatalogItem[] | undefined): CheckListItem[] => (items ?? []).map((i) => ({ id: i.id, label: localName(i) }));

  const lists = [
    { key: 'region_ids', label: t('content.campaigns.audience.regions'), items: regionItems(regions.data ?? []), loading: regions.isPending },
    { key: 'purpose_ids', label: t('content.campaigns.audience.purposes'), items: flat(purposes.data), loading: purposes.isPending },
    { key: 'property_type_ids', label: t('content.campaigns.audience.propertyTypes'), items: flat(types.data), loading: types.isPending },
  ] as const;

  return (
    <Dialog open onClose={onClose} size="xl" title={campaign ? t('content.campaigns.edit') : t('content.campaigns.create')}
      description={campaign ? campaign.title.ar : t('content.campaigns.createHint')}
      footer={
        <>
          <Button size="sm" variant="ghost" onClick={onClose}>{t('common.cancel')}</Button>
          <Button size="sm" variant="primary" type="submit" form={formId} loading={save.isPending}>
            {campaign ? t('ui.saveChanges') : t('content.campaigns.saveDraft')}
          </Button>
        </>
      }>
      <form id={formId} className="space-y-5" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
        <FormGrid>
          <Field label={t('content.category')} hint={t(`content.campaigns.categoryHint.${draft.category}`)} error={err('category')}>
            <Select required value={draft.category} onChange={(e) => set('category', e.target.value as CampaignCategory)}>
              {CAMPAIGN_CATEGORIES.map((c) => <option key={c} value={c}>{t(`content.campaigns.categories.${c}`)}</option>)}
            </Select>
          </Field>
        </FormGrid>
        <FormGrid>
          {LANGS.map((l) => (
            <Field key={l} label={langLabel(t, t('content.campaigns.fields.title'), l)} error={err(`title_${l}`)}>
              <TextInput {...langProps(l)} required minLength={2} maxLength={200}
                value={draft[`title_${l}` as const]} onChange={(e) => set(`title_${l}` as const, e.target.value)} />
            </Field>
          ))}
          {LANGS.map((l) => (
            <Field key={l} label={langLabel(t, t('content.campaigns.fields.body'), l)} error={err(`body_${l}`)}>
              <TextArea {...langProps(l)} rows={4} required minLength={2} maxLength={1000}
                value={draft[`body_${l}` as const]} onChange={(e) => set(`body_${l}` as const, e.target.value)} />
            </Field>
          ))}
        </FormGrid>

        <div className="space-y-4 border-t border-line pt-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0">
              <h3 className="text-[13.5px] font-semibold text-ink-950">{t('content.campaigns.audience.title')}</h3>
              <p className="mt-0.5 max-w-md text-xs text-ink-500">{t('content.campaigns.audience.hint')}</p>
            </div>
            <div className="w-full sm:w-72"><AudiencePreview category={draft.category} audience={draft.audience} /></div>
          </div>
          {exact('audience') && <p role="alert" className="text-xs text-red-700">{exact('audience')}</p>}
          <FormGrid>
            <FieldGroup label={t('content.campaigns.audience.accountTypes')} error={err('audience.account_types')}>
              <CheckChips value={draft.audience.account_types ?? []} onChange={(v) => setAudience('account_types', v)}
                options={AUDIENCE_ACCOUNT_TYPES.map((v) => ({ value: v, label: t(`content.campaigns.accountTypes.${v}`) }))} />
            </FieldGroup>
            <FieldGroup label={t('content.campaigns.audience.languages')} error={err('audience.languages')}>
              <CheckChips value={draft.audience.languages ?? []} onChange={(v) => setAudience('languages', v)}
                options={AUDIENCE_LANGUAGES.map((v) => ({ value: v, label: t(`content.campaigns.languages.${v}`) }))} />
            </FieldGroup>
          </FormGrid>
          <div className="grid gap-4 md:grid-cols-3">
            {lists.map((list) => {
              const value = draft.audience[list.key] ?? [];
              return (
                <FieldGroup key={list.key} label={list.label} error={err(`audience.${list.key}`)}
                  hint={list.key === 'region_ids' ? t('content.campaigns.audience.interestHint') : undefined}
                  aside={<SelectionCount n={value.length} max={AUDIENCE_LIMITS[list.key]} />}>
                  <CheckList label={list.label} items={list.items} loading={list.loading} max={AUDIENCE_LIMITS[list.key]}
                    value={value} onChange={(v) => setAudience(list.key, v)} />
                </FieldGroup>
              );
            })}
          </div>
        </div>

        <FormGrid className="border-t border-line pt-5">
          <Field label={t('content.campaigns.deepLink.title')} error={err('deep_link.screen') ?? exact('deep_link')}>
            <Select value={draft.screen} onChange={(e) => set('screen', e.target.value as CampaignScreen | '')}>
              <option value="">{t('content.campaigns.deepLink.none')}</option>
              {CAMPAIGN_SCREENS.map((s) => <option key={s} value={s}>{t(`content.campaigns.screens.${s}`)}</option>)}
            </Select>
          </Field>
          {(draft.screen === 'listing' || draft.screen === 'office') && (
            <TargetPicker key={draft.screen} kind={draft.screen === 'office' ? 'organization' : 'listing'}
              id={draft.target_id} onChange={(id) => set('target_id', id)} error={err('deep_link.target_id')} />
          )}
          {draft.screen && draft.screen !== 'listing' && draft.screen !== 'office' && (
            <Field label={t('content.campaigns.deepLink.target')} hint={t('content.campaigns.deepLink.targetHint')} error={err('deep_link.target_id')}>
              <TextInput dir="ltr" className="num" pattern={UUID_PATTERN} placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
                value={draft.target_id} onChange={(e) => set('target_id', e.target.value)} />
            </Field>
          )}
        </FormGrid>
        <FormError error={save.error} except={FIELDS} />
      </form>
    </Dialog>
  );
}

/** Send a draft now or schedule it (§26.6). Sending now cannot be undone; a scheduled campaign can be cancelled until its time. */
function SendDialog({ campaign, canPreview, onClose }: { campaign: Campaign; canPreview: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [mode, setMode] = useState<'now' | 'schedule'>('now');
  const [at, setAt] = useState(() => localInputFromNow(60));
  const scheduledAt = mode === 'schedule' ? fromLocalInput(at) : null;
  const inPast = mode === 'schedule' && (!scheduledAt || new Date(scheduledAt).getTime() <= Date.now());
  const send = useMutation({
    mutationFn: () => api.content.sendCampaign(campaign.id, scheduledAt),
    onSuccess: (next) => {
      qc.setQueryData([...QUERY_KEY, next.id], next);
      void qc.invalidateQueries({ queryKey: QUERY_KEY });
      onClose();
    },
  });

  return (
    <Dialog open onClose={onClose} title={t('content.campaigns.sendTitle')} description={campaign.title.ar} footer={
      <>
        <Button size="sm" variant="ghost" onClick={onClose}>{t('common.cancel')}</Button>
        <Button size="sm" variant="primary" loading={send.isPending} disabled={inPast} onClick={() => send.mutate()}>
          <Send />{mode === 'now' ? t('content.campaigns.sendNow') : t('content.campaigns.schedule')}
        </Button>
      </>
    }>
      <div className="space-y-4">
        <Segmented label={t('content.campaigns.sendTitle')} value={mode} onChange={(v) => { send.reset(); setMode(v); }}
          options={[{ value: 'now', label: t('content.campaigns.sendNow') }, { value: 'schedule', label: t('content.campaigns.schedule') }]} />
        {mode === 'schedule' && (
          <Field label={t('content.campaigns.scheduledAt')} hint={t('content.campaigns.scheduleHint')}
            error={inPast ? t('content.campaigns.scheduleInPast') : errorFor(send.error, 'scheduled_at')}>
            <TextInput type="datetime-local" className="num" required min={localInputFromNow(1)} value={at}
              onChange={(e) => { send.reset(); setAt(e.target.value); }} />
          </Field>
        )}
        {mode === 'now' && <p className="text-[13.5px] leading-relaxed text-ink-700">{t('content.campaigns.sendNowHint')}</p>}
        {canPreview && <AudiencePreview category={campaign.category} audience={campaign.audience ?? {}} />}
        <FormError error={send.error} except={['scheduled_at']} />
      </div>
    </Dialog>
  );
}
