import { useId, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { CopyPlus, ExternalLink, Info, Plus, ScrollText } from 'lucide-react';
import { api } from '@/api';
import { LEGAL_PAGE_TYPES, type LegalPage, type LegalPageInput, type LegalPageType } from '@/api/modules/content';
import { can } from '@/domain/rbac';
import { usePermissions } from '@/features/auth/sessionStore';
import { PageHeader } from '@/components/ui/PageHeader';
import { Segmented } from '@/components/ui/Tabs';
import { FilterBar } from '@/components/ui/Filters';
import { DataTable } from '@/components/ui/DataTable';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Dialog, Field } from '@/components/ui/Dialog';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { errorFor, FormError, FormGrid, TextArea, TextInput } from '@/components/ui/Form';
import { Banner as Notice, GUTTER, Prop, Section, SectionHeader } from '@/components/ui/Section';
import { ErrorState, Loading } from '@/components/ui/States';
import { fmtDateTime } from '@/lib/format';
import { cn } from '@/lib/cn';
import { BackLink, ContentTabs, LANGS, langLabel, langProps, type Translate } from './kit';

const QUERY_KEY = ['legal-pages'];
const FIELDS = ['type', 'version', 'title_ar', 'title_en', 'body_ar', 'body_en'];

const listQuery = (type: LegalPageType) => ({
  queryKey: [...QUERY_KEY, 'list', type],
  queryFn: () => api.content.legalPages({ type }),
});

function StatusBadge({ page, currentId, t }: { page: LegalPage; currentId: string | null | undefined; t: Translate }) {
  if (page.id === currentId) return <Badge dot tone="green">{t('content.legal.status.current')}</Badge>;
  if (page.status === 'published') return <Badge>{t('content.legal.status.published')}</Badge>;
  return <Badge dot tone="amber">{t('content.legal.status.draft')}</Badge>;
}

/** Versions of the terms or the privacy policy (§25.10), one type at a time. */
export function LegalPages() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const canManage = can(usePermissions(), 'content.manage');
  const [params, setParams] = useSearchParams();
  const type: LegalPageType = params.get('type') === 'privacy' ? 'privacy' : 'terms';
  const [creating, setCreating] = useState(false);
  const q = useQuery(listQuery(type));
  const currentId = q.data?.current[type];
  const current = q.data?.items.find((p) => p.id === currentId);

  return (
    <>
      <PageHeader icon={ScrollText} title={t('content.tabs.legal')} subtitle={t('content.legal.subtitle')} tabs={<ContentTabs />}
        actions={canManage ? <Button size="sm" variant="primary" onClick={() => setCreating(true)}><Plus />{t('content.legal.create')}</Button> : undefined} />
      <FilterBar>
        <Segmented label={t('content.legal.fields.type')} value={type} onChange={(v) => setParams({ type: v }, { replace: true })}
          options={LEGAL_PAGE_TYPES.map((v) => ({ value: v, label: t(`content.legal.types.${v}`) }))} />
        {q.data && (
          <span className="text-xs text-ink-500">
            {current ? t('content.legal.currentIs', { version: current.version }) : t('content.legal.noCurrent')}
          </span>
        )}
      </FilterBar>
      <DataTable rowKey={(r) => r.id} onRowClick={(r) => navigate(`/content/legal/${r.id}`)} empty={t('content.legal.empty')}
        query={{ isPending: q.isPending, isError: q.isError, isFetching: q.isFetching, error: q.error, data: q.data?.items, refetch: q.refetch }}
        columns={[
          { key: 'version', header: t('content.cols.version'), cell: (r) => <bdi className="num font-medium text-ink-950">{r.version}</bdi> },
          { key: 'title', header: t('content.cols.title'), cell: (r) => r.title_ar },
          { key: 'status', header: t('ui.status'), cell: (r) => <StatusBadge page={r} currentId={currentId} t={t} /> },
          { key: 'published', header: t('content.cols.publishedAt'), cell: (r) => (r.published_at ? fmtDateTime(r.published_at) : '—') },
          { key: 'edited', header: t('content.cols.editedAt'), className: 'hidden md:table-cell', cell: (r) => (r.edited_at ? fmtDateTime(r.edited_at) : '—') },
        ]} />
      {creating && (
        <LegalEditor type={type} source={current ?? null} taken={q.data?.items.map((p) => p.version) ?? []}
          onClose={() => setCreating(false)} onSaved={(doc) => navigate(`/content/legal/${doc.id}`)} />
      )}
    </>
  );
}

/** One version: its text, and for a draft the edit, publish and delete actions. A published version is read-only. */
export function LegalPageDetail({ id }: { id: string }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const canManage = can(usePermissions(), 'content.manage');
  const q = useQuery({ queryKey: [...QUERY_KEY, 'doc', id], queryFn: () => api.content.legalPage(id) });
  const type = q.data?.type ?? 'terms';
  const siblings = useQuery({ ...listQuery(type), enabled: !!q.data });
  const [dialog, setDialog] = useState<'edit' | 'copy' | 'publish' | 'delete' | null>(null);
  const close = () => setDialog(null);
  const refresh = () => { void qc.invalidateQueries({ queryKey: QUERY_KEY }); };

  const publish = useMutation({
    mutationFn: () => api.content.publishLegalPage(id),
    onSuccess: () => { refresh(); close(); },
  });
  const remove = useMutation({
    mutationFn: () => api.content.deleteLegalPage(id),
    onSuccess: () => {
      qc.removeQueries({ queryKey: [...QUERY_KEY, 'doc', id] });
      refresh();
      navigate(`/content/legal?type=${type}`);
    },
  });

  if (q.isPending) return <Loading />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  const doc = q.data;
  const draft = doc.status === 'draft';
  const isCurrent = siblings.data?.current[doc.type] === doc.id;

  return (
    <>
      <PageHeader icon={ScrollText} title={`${t(`content.legal.types.${doc.type}`)} · ${doc.version}`} subtitle={doc.title_ar}
        meta={siblings.data && <StatusBadge page={doc} currentId={siblings.data.current[doc.type]} t={t} />}
        actions={
          <>
            {isCurrent && (
              <a href={doc.url} target="_blank" rel="noreferrer"
                className="inline-flex h-8 items-center gap-1.5 rounded-[10px] px-3 text-[13px] font-medium text-ink-700 hover:bg-ink-100 [&_svg]:size-3.5">
                <ExternalLink aria-hidden />{t('content.legal.openSite')}
              </a>
            )}
            {canManage && draft && (
              <>
                <Button size="sm" variant="danger" onClick={() => setDialog('delete')}>{t('ui.delete')}</Button>
                <Button size="sm" onClick={() => setDialog('edit')}>{t('ui.edit')}</Button>
                <Button size="sm" variant="primary" onClick={() => setDialog('publish')}>{t('ui.publish')}</Button>
              </>
            )}
            {canManage && !draft && <Button size="sm" onClick={() => setDialog('copy')}><CopyPlus />{t('content.legal.copy')}</Button>}
          </>
        } />
      {!draft && <Notice tone="sky" icon={<Info />}>{t('content.legal.publishedNote')}</Notice>}
      <dl className={cn('grid gap-x-8 py-5 sm:grid-cols-2', GUTTER)}>
        <Prop label={t('content.cols.version')}><bdi className="num">{doc.version}</bdi></Prop>
        <Prop label={t('content.cols.publishedAt')}>{doc.published_at ? fmtDateTime(doc.published_at) : '—'}</Prop>
        <Prop label={t('ui.createdAt')}>{doc.created_at ? fmtDateTime(doc.created_at) : '—'}</Prop>
        <Prop label={t('content.cols.editedAt')}>{doc.edited_at ? fmtDateTime(doc.edited_at) : '—'}</Prop>
      </dl>
      {LANGS.map((l) => {
        const title = l === 'ar' ? doc.title_ar : doc.title_en;
        const body = l === 'ar' ? doc.body_ar : doc.body_en;
        return (
          <Section key={l}>
            <SectionHeader icon={<ScrollText />} title={langLabel(t, t('content.legal.fields.body'), l)} />
            <div {...langProps(l)} className={cn('max-w-3xl pb-8', GUTTER)}>
              {body ? (
                <>
                  {title && <h2 className="mb-3 text-[16px] font-semibold text-ink-950">{title}</h2>}
                  <p className="whitespace-pre-wrap text-[14px] leading-7 text-ink-800">{body}</p>
                </>
              ) : <p className="text-[13px] text-ink-500">{t('content.legal.noEnglish')}</p>}
            </div>
          </Section>
        );
      })}
      <BackLink to={`/content/legal?type=${doc.type}`} />

      {dialog === 'edit' && <LegalEditor type={doc.type} doc={doc} onClose={close} />}
      {dialog === 'copy' && (
        <LegalEditor type={doc.type} source={doc} taken={siblings.data?.items.map((p) => p.version) ?? []}
          onClose={close} onSaved={(created) => { close(); navigate(`/content/legal/${created.id}`); }} />
      )}
      <ConfirmDialog open={dialog === 'publish'} onClose={close} title={t('content.legal.publishTitle')}
        description={t('content.legal.publishHint', { type: t(`content.legal.types.${doc.type}`), version: doc.version })}
        confirmLabel={t('ui.publish')} loading={publish.isPending} error={publish.error} onConfirm={() => publish.mutate()} />
      <ConfirmDialog open={dialog === 'delete'} onClose={close} danger title={t('content.legal.deleteTitle')}
        description={t('content.legal.deleteHint', { version: doc.version })}
        confirmLabel={t('ui.delete')} loading={remove.isPending} error={remove.error} onConfirm={() => remove.mutate()} />
    </>
  );
}

interface LegalDraft { version: string; title_ar: string; title_en: string; body_ar: string; body_en: string }

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/**
 * Create a draft (blank, or starting from `source`'s text) or edit the draft `doc`.
 * The type is fixed: the list's selected type, or the type of the version it starts from.
 */
function LegalEditor({ type, doc, source, taken = [], onClose, onSaved }: {
  type: LegalPageType; doc?: LegalPage; source?: LegalPage | null; taken?: string[];
  onClose: () => void; onSaved?: (doc: LegalPage) => void;
}) {
  const { t, i18n } = useTranslation();
  const qc = useQueryClient();
  const formId = useId();
  const [draft, setDraft] = useState<LegalDraft>(() => {
    if (doc) return { version: doc.version, title_ar: doc.title_ar, title_en: doc.title_en ?? '', body_ar: doc.body_ar, body_en: doc.body_en ?? '' };
    const name = (lng: 'ar' | 'en') => i18n.getFixedT(lng)(`content.legal.types.${type}`);
    return {
      version: taken.includes(today()) ? '' : today(),
      title_ar: source?.title_ar ?? name('ar'), title_en: source ? source.title_en ?? '' : name('en'),
      body_ar: source?.body_ar ?? '', body_en: source?.body_en ?? '',
    };
  });
  const setField = (key: keyof LegalDraft, value: string) => { save.reset(); setDraft((d) => ({ ...d, [key]: value })); };

  const save = useMutation({
    mutationFn: () => {
      const body: LegalPageInput = {
        version: draft.version.trim(),
        title_ar: draft.title_ar.trim(),
        title_en: draft.title_en.trim() || null,
        body_ar: draft.body_ar.trim(),
        body_en: draft.body_en.trim() || null,
      };
      return doc ? api.content.updateLegalPage(doc.id, body) : api.content.createLegalPage({ type, ...body });
    },
    onSuccess: (saved) => {
      void qc.invalidateQueries({ queryKey: QUERY_KEY });
      if (onSaved) onSaved(saved);
      else onClose();
    },
  });

  const typeName = t(`content.legal.types.${type}`);
  return (
    <Dialog open onClose={onClose} size="xl"
      title={doc ? t('content.legal.edit') : t('content.legal.createOf', { type: typeName })}
      description={doc ? `${typeName} · ${doc.version}` : source ? t('content.legal.startsFrom', { version: source.version }) : t('content.legal.createHint')}
      footer={
        <>
          <Button size="sm" variant="ghost" onClick={onClose}>{t('common.cancel')}</Button>
          <Button size="sm" variant="primary" type="submit" form={formId} loading={save.isPending}>
            {doc ? t('ui.saveChanges') : t('content.legal.saveDraft')}
          </Button>
        </>
      }>
      <form id={formId} className="space-y-4" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
        <FormGrid>
          <Field label={t('content.legal.fields.version')} hint={t('content.legal.fields.versionHint')} error={errorFor(save.error, 'version', 'type')}>
            <TextInput dir="ltr" className="num" required maxLength={40} pattern="[A-Za-z0-9._\-]+" value={draft.version}
              onChange={(e) => setField('version', e.target.value)} />
          </Field>
        </FormGrid>
        <FormGrid>
          {LANGS.map((l) => (
            <Field key={l} label={langLabel(t, t('content.legal.fields.title'), l)} error={errorFor(save.error, `title_${l}`)}>
              <TextInput {...langProps(l)} required={l === 'ar'} minLength={l === 'ar' ? 2 : undefined} maxLength={200}
                value={draft[`title_${l}` as const]} onChange={(e) => setField(`title_${l}` as const, e.target.value)} />
            </Field>
          ))}
        </FormGrid>
        {LANGS.map((l) => (
          <Field key={l} label={langLabel(t, t('content.legal.fields.body'), l)} hint={t('content.legal.fields.bodyHint')} error={errorFor(save.error, `body_${l}`)}>
            <TextArea {...langProps(l)} rows={14} required={l === 'ar'} minLength={l === 'ar' ? 20 : undefined} maxLength={100000}
              className="leading-6" value={draft[`body_${l}` as const]} onChange={(e) => setField(`body_${l}` as const, e.target.value)} />
          </Field>
        ))}
        <FormError error={save.error} except={FIELDS} />
      </form>
    </Dialog>
  );
}
