import { useId, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { ArrowRight, FileSignature, Pencil, Plus, ScrollText, Trash2, Users } from 'lucide-react';
import { api } from '@/api';
import type { TermsInput, TermsVersion } from '@/api/modules/brokerage';
import { can } from '@/domain/rbac';
import { usePermissions } from '@/features/auth/sessionStore';
import { PageHeader } from '@/components/ui/PageHeader';
import { FilterBar, FilterSelect, SearchInput } from '@/components/ui/Filters';
import { DataTable } from '@/components/ui/DataTable';
import { Badge, type Tone } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Dialog, Field } from '@/components/ui/Dialog';
import { errorFor, FormError, FormGrid, TextArea, TextInput } from '@/components/ui/Form';
import { ErrorState, Loading } from '@/components/ui/States';
import { GUTTER, Prop, Section, SectionHeader } from '@/components/ui/Section';
import { PersonName } from '@/components/domain/PersonName';
import { fmtDate, fmtDateTime } from '@/lib/format';
import { cn } from '@/lib/cn';

/**
 * Brokerage terms (§17): numbered bilingual versions, draft → published → retired, one
 * published at a time; and the consent register (§17.7–17.8). View: brokerage_terms.view;
 * drafts: brokerage_terms.manage; publishing: brokerage_terms.publish.
 */

const STATUSES: TermsVersion['status'][] = ['published', 'draft', 'retired'];
const STATUS_TONE: Record<TermsVersion['status'], Tone> = { published: 'green', draft: 'amber', retired: 'neutral' };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Today as YYYY-MM-DD (local), the earliest `effective_on`. */
function today(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function StatusBadge({ status }: { status: TermsVersion['status'] }) {
  const { t } = useTranslation();
  return <Badge tone={STATUS_TONE[status]} dot>{t(`brokerage.terms.status.${status}`)}</Badge>;
}

const titleOf = (v: TermsVersion, en: boolean) => (en ? v.title_en || v.title_ar : v.title_ar || v.title_en);

/** §17.1: the versions, newest first, with a draft button for brokerage_terms.manage. */
export function TermsIndex({ tabs }: { tabs: ReactNode }) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const canManage = can(usePermissions(), 'brokerage_terms.manage');
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<TermsVersion['status'] | ''>('');
  const [creating, setCreating] = useState(false);
  const q = useQuery({
    queryKey: ['terms', { page, status }],
    queryFn: () => api.brokerage.terms({ page, status: status || undefined }),
    placeholderData: keepPreviousData,
  });
  const en = i18n.language === 'en';
  return (
    <>
      <PageHeader icon={ScrollText} title={t('brokerage.tabs.terms')} subtitle={t('brokerage.terms.subtitle')} tabs={tabs}
        actions={canManage && <Button size="sm" variant="primary" onClick={() => setCreating(true)}><Plus />{t('brokerage.terms.create')}</Button>} />
      <FilterBar>
        <FilterSelect label={t('ui.status')} value={status} onChange={(v) => { setStatus(v); setPage(1); }}
          options={STATUSES.map((s) => ({ value: s, label: t(`brokerage.terms.status.${s}`) }))} />
      </FilterBar>
      <DataTable query={q} rowKey={(r) => r.id} onPage={setPage} onRowClick={(r) => navigate(`/inquiries/terms/${r.id}`)}
        empty={t('ui.noResults')} emptyIcon={<ScrollText />}
        columns={[
          { key: 'n', header: '#', cell: (r) => <span className="num font-medium">{r.version_number}</span>, className: 'w-14' },
          { key: 'title', header: t('brokerage.cols.title'), cell: (r) => titleOf(r, en) },
          {
            key: 'status', header: t('ui.status'), cell: (r) => (
              <span className="inline-flex items-center gap-2">
                <StatusBadge status={r.status} />
                {r.status === 'published' && <span className="text-xs font-medium text-green-700">{t('brokerage.terms.current')}</span>}
              </span>
            ),
          },
          { key: 'eff', header: t('brokerage.terms.effectiveOn'), cell: (r) => (r.effective_on ? fmtDate(r.effective_on) : '—') },
          { key: 'pub', header: t('brokerage.terms.publishedAt'), cell: (r) => (r.published_at ? fmtDateTime(r.published_at) : '—') },
          { key: 'c', header: t('brokerage.consents'), cell: (r) => <span className="num">{r.consents_count ?? '—'}</span> },
        ]} />
      {creating && <TermsDialog onClose={() => setCreating(false)} onSaved={(v) => navigate(`/inquiries/terms/${v.id}`)} />}
    </>
  );
}

/** §17.3: one version, with its draft actions (§17.4–17.6) and its consent log (§17.7). */
export function TermsDetail({ id }: { id: string }) {
  const { t, i18n } = useTranslation();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const permissions = usePermissions();
  const q = useQuery({ queryKey: ['terms', id], queryFn: () => api.brokerage.termsVersion(id) });
  const [editing, setEditing] = useState(false);
  const [confirm, setConfirm] = useState<'publish' | 'delete' | null>(null);
  const refresh = () => { void qc.invalidateQueries({ queryKey: ['terms'] }); };
  const publish = useMutation({
    mutationFn: () => api.brokerage.publishTerms(id),
    onSuccess: () => { setConfirm(null); refresh(); void qc.invalidateQueries({ queryKey: ['consents'] }); },
  });
  const remove = useMutation({
    mutationFn: () => api.brokerage.deleteTerms(id),
    onSuccess: () => {
      setConfirm(null);
      // Mark stale without refetching here: the deleted version would 404; the list refetches when it mounts.
      void qc.invalidateQueries({ queryKey: ['terms'], refetchType: 'none' });
      navigate('/inquiries/terms', { replace: true });
    },
  });
  const back = <Button size="sm" variant="ghost" onClick={() => navigate('/inquiries/terms')}><ArrowRight className="ltr:rotate-180" />{t('common.back')}</Button>;

  if (q.isPending) return <><PageHeader icon={ScrollText} title={t('brokerage.tabs.terms')} actions={back} /><Loading /></>;
  if (q.isError) return <><PageHeader icon={ScrollText} title={t('brokerage.tabs.terms')} actions={back} /><ErrorState error={q.error} onRetry={() => q.refetch()} /></>;
  const v = q.data;
  const en = i18n.language === 'en';
  const isDraft = v.status === 'draft';
  const mutation = confirm === 'publish' ? publish : remove;

  return (
    <>
      <PageHeader icon={ScrollText} title={`${t('brokerage.terms.version', { n: v.version_number })} · ${titleOf(v, en)}`}
        meta={<StatusBadge status={v.status} />}
        actions={
          <>
            {back}
            {isDraft && can(permissions, 'brokerage_terms.manage') && (
              <>
                <Button size="sm" onClick={() => setEditing(true)}><Pencil />{t('brokerage.terms.edit')}</Button>
                <Button size="sm" variant="danger" onClick={() => { remove.reset(); setConfirm('delete'); }}><Trash2 />{t('brokerage.terms.delete')}</Button>
              </>
            )}
            {isDraft && can(permissions, 'brokerage_terms.publish') && (
              <Button size="sm" variant="primary" onClick={() => { publish.reset(); setConfirm('publish'); }}><FileSignature />{t('brokerage.terms.publish')}</Button>
            )}
          </>
        } />
      <dl className={cn('grid gap-x-8 py-4 sm:grid-cols-2', GUTTER)}>
        <Prop label={t('brokerage.terms.effectiveOn')}>{v.effective_on ? fmtDate(v.effective_on) : '—'}</Prop>
        <Prop label={t('brokerage.consents')}><span className="num">{v.consents_count ?? '—'}</span></Prop>
        <Prop label={t('brokerage.terms.publishedAt')}>{v.published_at ? fmtDateTime(v.published_at) : '—'}</Prop>
        <Prop label={t('brokerage.terms.retiredAt')}>{v.retired_at ? fmtDateTime(v.retired_at) : '—'}</Prop>
        <Prop label={t('brokerage.terms.hash')} className="sm:col-span-2">
          <bdi dir="ltr" className="break-all font-mono text-[12px] text-ink-700">{v.body_hash}</bdi>
        </Prop>
      </dl>
      <Section>
        <SectionHeader icon={<ScrollText />} title={t('brokerage.terms.bodies')} />
        <div className={cn('grid gap-6 pb-6 lg:grid-cols-2', GUTTER)}>
          {(['ar', 'en'] as const).map((lang) => (
            <article key={lang} dir={lang === 'ar' ? 'rtl' : 'ltr'} lang={lang} className="rounded-xl border border-line bg-surface p-4">
              <h3 className="mb-2 text-[14px] font-semibold text-ink-950">{lang === 'ar' ? v.title_ar : v.title_en}</h3>
              <p className="whitespace-pre-wrap text-[13.5px] leading-relaxed text-ink-800">{lang === 'ar' ? v.body_ar : v.body_en}</p>
            </article>
          ))}
        </div>
      </Section>
      {!isDraft && <VersionConsents version={v} />}

      {editing && <TermsDialog version={v} onClose={() => setEditing(false)} />}
      <ConfirmDialog open={!!confirm} onClose={() => setConfirm(null)} danger={confirm === 'delete'}
        title={confirm === 'delete' ? t('brokerage.terms.deleteTitle', { n: v.version_number }) : t('brokerage.terms.publishTitle', { n: v.version_number })}
        description={confirm === 'delete' ? t('brokerage.terms.deleteHint') : t('brokerage.terms.publishHint')}
        confirmLabel={confirm === 'delete' ? t('ui.delete') : t('brokerage.terms.publish')}
        loading={mutation.isPending} error={mutation.error} onConfirm={() => mutation.mutate()} />
    </>
  );
}

/** §17.7: who accepted this version, newest first (50 a page). */
function VersionConsents({ version }: { version: TermsVersion }) {
  const { t } = useTranslation();
  const [page, setPage] = useState(1);
  const q = useQuery({
    queryKey: ['consents', 'version', version.id, page],
    queryFn: () => api.brokerage.consents(version.id, { page }),
    placeholderData: keepPreviousData,
  });
  return (
    <Section className="flex flex-col">
      <SectionHeader icon={<Users />} title={t('brokerage.terms.consentsLog')} />
      <DataTable query={q} rowKey={(r) => r.id} onPage={setPage} empty={t('brokerage.terms.noConsents')}
        columns={[
          { key: 'at', header: t('brokerage.acceptedAt'), cell: (r) => fmtDateTime(r.accepted_at) },
          { key: 'user', header: t('brokerage.terms.user'), cell: (r) => <bdi dir="ltr" title={r.user_id} className="font-mono text-[12.5px]">{r.user_id}</bdi> },
          { key: 'ip', header: t('brokerage.terms.ip'), cell: (r) => <bdi dir="ltr" className="num">{r.accepted_ip ?? '—'}</bdi> },
          { key: 'ua', header: t('brokerage.terms.device'), className: 'hidden lg:table-cell', cell: (r) => <span dir="ltr" title={r.accepted_user_agent ?? ''} className="block max-w-72 truncate text-xs text-ink-500">{r.accepted_user_agent ?? '—'}</span> },
          {
            key: 'hash', header: t('brokerage.terms.hash'), cell: (r) => r.accepted_body_hash === version.body_hash
              ? <Badge tone="green">{t('brokerage.terms.hashMatch')}</Badge>
              : <Badge tone="red">{t('brokerage.terms.hashMismatch')}</Badge>,
          },
        ]} />
    </Section>
  );
}

/** Create a draft (§17.2) or edit one (§17.4). Mount it only while open. */
function TermsDialog({ version, onClose, onSaved }: { version?: TermsVersion; onClose: () => void; onSaved?: (v: TermsVersion) => void }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const formId = useId();
  const [form, setForm] = useState<Required<TermsInput>>({
    title_ar: version?.title_ar ?? '', title_en: version?.title_en ?? '',
    body_ar: version?.body_ar ?? '', body_en: version?.body_en ?? '',
    effective_on: version?.effective_on ?? '',
  });
  const set = (key: keyof TermsInput, value: string) => setForm((f) => ({ ...f, [key]: value }));
  const mut = useMutation({
    mutationFn: () => {
      const input: TermsInput = {
        title_ar: form.title_ar.trim(), title_en: form.title_en.trim(),
        body_ar: form.body_ar.trim(), body_en: form.body_en.trim(),
        effective_on: form.effective_on || null,
      };
      if (!version) return api.brokerage.createTerms(input);
      // PATCH only what changed: an untouched effective_on that is now in the past would fail `after_or_equal:today`.
      const changed = Object.fromEntries(Object.entries(input).filter(([k, val]) => val !== (version[k as keyof TermsInput] ?? null))) as Partial<TermsInput>;
      return api.brokerage.updateTerms(version.id, changed);
    },
    onSuccess: (saved) => {
      void qc.invalidateQueries({ queryKey: ['terms'] });
      onSaved?.(saved);
      onClose();
    },
  });
  const fields = ['title_ar', 'title_en', 'body_ar', 'body_en', 'effective_on'];

  return (
    <Dialog open onClose={onClose} size="xl"
      title={version ? `${t('brokerage.terms.edit')} · ${t('brokerage.terms.version', { n: version.version_number })}` : t('brokerage.terms.create')}
      footer={
        <>
          <Button size="sm" variant="ghost" onClick={onClose}>{t('common.cancel')}</Button>
          <Button size="sm" variant="primary" type="submit" form={formId} loading={mut.isPending}>{t('common.save')}</Button>
        </>
      }>
      <form id={formId} className="space-y-4" onSubmit={(e) => { e.preventDefault(); mut.mutate(); }}>
        <FormGrid>
          {(['ar', 'en'] as const).map((lang) => (
            <Field key={lang} label={t(lang === 'ar' ? 'brokerage.terms.titleAr' : 'brokerage.terms.titleEn')} hint={t('brokerage.terms.titleHint')} error={errorFor(mut.error, `title_${lang}`)}>
              <TextInput dir={lang === 'ar' ? 'rtl' : 'ltr'} lang={lang} autoFocus={lang === 'ar'} required minLength={3} maxLength={255}
                value={form[`title_${lang}`]} onChange={(e) => set(`title_${lang}`, e.target.value)} />
            </Field>
          ))}
          {(['ar', 'en'] as const).map((lang) => (
            <Field key={lang} label={t(lang === 'ar' ? 'brokerage.terms.bodyAr' : 'brokerage.terms.bodyEn')} hint={t('brokerage.terms.bodyHint')} error={errorFor(mut.error, `body_${lang}`)}>
              <TextArea dir={lang === 'ar' ? 'rtl' : 'ltr'} lang={lang} required minLength={20} className="min-h-72"
                value={form[`body_${lang}`]} onChange={(e) => set(`body_${lang}`, e.target.value)} />
            </Field>
          ))}
        </FormGrid>
        <Field label={`${t('brokerage.terms.effectiveOn')} ${t('ui.optional')}`} hint={t('brokerage.terms.effectiveHint')} error={errorFor(mut.error, 'effective_on')} className="sm:max-w-xs">
          <TextInput type="date" min={today()} value={form.effective_on ?? ''} onChange={(e) => set('effective_on', e.target.value)} />
        </Field>
        <FormError error={mut.error} except={fields} />
      </form>
    </Dialog>
  );
}

/** §17.8: consents across every version, by owner, listing or version. Filters combine. */
export function ConsentsRegister({ tabs }: { tabs: ReactNode }) {
  const { t, i18n } = useTranslation();
  const [page, setPage] = useState(1);
  const [listing, setListing] = useState('');
  const [userId, setUserId] = useState('');
  const [versionId, setVersionId] = useState('');
  const owner = userId.trim();
  const ownerValid = owner === '' || UUID.test(owner);
  const versions = useQuery({ queryKey: ['terms', 'options'], queryFn: () => api.brokerage.terms({ per_page: 100 }), staleTime: 60_000 });
  const q = useQuery({
    queryKey: ['consents', { page, listing, owner, versionId }],
    queryFn: () => api.brokerage.searchConsents({
      page,
      listing_reference: listing.trim() || undefined,
      user_id: owner || undefined,
      terms_version_id: versionId || undefined,
    }),
    enabled: ownerValid,
    placeholderData: keepPreviousData,
  });
  const en = i18n.language === 'en';
  return (
    <>
      <PageHeader icon={Users} title={t('brokerage.tabs.consents')} subtitle={t('brokerage.consentSearch.hint')} tabs={tabs} />
      <FilterBar>
        <SearchInput value={listing} onChange={(v) => { setListing(v); setPage(1); }} placeholder={t('brokerage.listingRef')} />
        <SearchInput value={userId} onChange={(v) => { setUserId(v); setPage(1); }} placeholder={t('brokerage.consentSearch.user')} className="sm:w-80" />
        <FilterSelect label={t('brokerage.consentSearch.version')} value={versionId} onChange={(v) => { setVersionId(v); setPage(1); }}
          options={(versions.data?.data ?? []).filter((v) => v.status !== 'draft')
            .map((v) => ({ value: v.id, label: `${t('brokerage.terms.version', { n: v.version_number })} · ${titleOf(v, en)}` }))} />
        {!ownerValid && <span role="alert" className="text-xs text-red-700">{t('brokerage.consentSearch.invalidUuid')}</span>}
      </FilterBar>
      <DataTable query={q} rowKey={(r) => r.id} onPage={setPage} empty={t('ui.noResults')} emptyIcon={<Users />}
        columns={[
          { key: 'owner', header: t('brokerage.owner'), cell: (r) => <PersonName name={r.owner?.display_name} role="owner" phoneMasked={r.owner?.phone_masked} /> },
          { key: 'ver', header: t('brokerage.consentSearch.version'), cell: (r) => <span className="num">{t('brokerage.terms.version', { n: r.version_number })}</span> },
          { key: 'at', header: t('brokerage.acceptedAt'), cell: (r) => fmtDateTime(r.accepted_at) },
          { key: 'lst', header: t('brokerage.cols.listing'), cell: (r) => <span className="num">{r.listings?.map((l) => l.reference).join('، ') || '—'}</span> },
          { key: 'ip', header: t('brokerage.terms.ip'), className: 'hidden lg:table-cell', cell: (r) => <bdi dir="ltr" className="num">{r.accepted_ip ?? '—'}</bdi> },
        ]} />
    </>
  );
}
