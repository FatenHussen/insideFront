import { useEffect, useId, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { ImagePlus, Megaphone, Plus } from 'lucide-react';
import { api } from '@/api';
import {
  BANNER_LINK_TYPES, BANNER_PLACEMENTS, BANNER_SCREENS, BANNER_STATUSES,
  type Banner, type BannerLinkType, type BannerPlacement, type BannerScreen, type BannerStatus,
} from '@/api/modules/content';
import { can } from '@/domain/rbac';
import { usePermissions } from '@/features/auth/sessionStore';
import { PageHeader } from '@/components/ui/PageHeader';
import { FilterBar, FilterSelect } from '@/components/ui/Filters';
import { DataTable } from '@/components/ui/DataTable';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Dialog, Field } from '@/components/ui/Dialog';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { errorFor, FormError, FormGrid, Select, TextInput, Toggle } from '@/components/ui/Form';
import { GUTTER, Prop } from '@/components/ui/Section';
import { ErrorState, Loading } from '@/components/ui/States';
import { ProtectedImage } from '@/components/domain/ProtectedImage';
import { fmtDate, fmtDateTime } from '@/lib/format';
import { cn } from '@/lib/cn';
import {
  bannerDraftOf, bannerImageProblem, bannerPayload, bannerPeriodInvalid, emptyBannerDraft, screenTakesTarget, type BannerDraft,
} from './bannerForm';
import { BackLink, bannerTone, ContentTabs, LANGS, langLabel, langProps, ToggleError } from './kit';

const QUERY_KEY = ['banners'];
const FIELDS = [
  'image', 'title_ar', 'title_en', 'subtitle_ar', 'subtitle_en', 'cta_label_ar', 'cta_label_en', 'placement', 'display_order',
  'starts_at', 'ends_at', 'link_type', 'link_screen', 'link_target_id', 'link_url', 'is_active',
];
const IMAGE_ACCEPT = 'image/jpeg,image/png,image/webp';
const UUID_PATTERN = '[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}';

/** Promotional banners (§25.1): every status, filterable by placement and status. */
export function Banners() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const canManage = can(usePermissions(), 'content.manage');
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<BannerStatus | ''>('');
  const [placement, setPlacement] = useState<BannerPlacement | ''>('');
  const [creating, setCreating] = useState(false);
  const q = useQuery({
    queryKey: [...QUERY_KEY, { page, status, placement }],
    queryFn: () => api.content.banners({ page, status: status || undefined, placement: placement || undefined }),
    placeholderData: keepPreviousData,
  });
  return (
    <>
      <PageHeader icon={Megaphone} title={t('nav.content')} subtitle={t('content.subtitle')} tabs={<ContentTabs />}
        actions={canManage ? <Button size="sm" variant="primary" onClick={() => setCreating(true)}><Plus />{t('content.banners.create')}</Button> : undefined} />
      <FilterBar>
        <FilterSelect label={t('content.placement')} value={placement} onChange={(v) => { setPlacement(v); setPage(1); }}
          options={BANNER_PLACEMENTS.map((p) => ({ value: p, label: t(`content.banners.placements.${p}`) }))} />
        <FilterSelect label={t('ui.status')} value={status} onChange={(v) => { setStatus(v); setPage(1); }}
          options={BANNER_STATUSES.map((s) => ({ value: s, label: t(`content.bannerStatus.${s}`) }))} />
      </FilterBar>
      <DataTable query={q} rowKey={(r) => r.id} onPage={setPage} onRowClick={(r) => navigate(`/content/banners/${r.id}`)} empty={t('ui.noResults')}
        columns={[
          { key: 'title', header: t('content.cols.title'), cell: (r) => <span className="font-medium text-ink-950">{r.title_ar}</span> },
          { key: 'place', header: t('content.placement'), cell: (r) => t(`content.banners.placements.${r.placement}`) },
          { key: 'status', header: t('ui.status'), cell: (r) => <Badge dot tone={bannerTone[r.status]}>{t(`content.bannerStatus.${r.status}`)}</Badge> },
          { key: 'period', header: t('content.cols.period'), className: 'hidden md:table-cell', cell: (r) => <span className="num">{fmtDate(r.starts_at)} – {fmtDate(r.ends_at)}</span> },
          { key: 'order', header: t('content.cols.order'), className: 'hidden lg:table-cell w-24', cell: (r) => <span className="num">{r.display_order}</span> },
        ]} />
      {creating && <BannerEditor onClose={() => setCreating(false)} onSaved={(b) => navigate(`/content/banners/${b.id}`)} />}
    </>
  );
}

/** One banner: its image (replaceable), its fields, edit and delete. */
export function BannerDetail({ id }: { id: string }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const canManage = can(usePermissions(), 'content.manage');
  const q = useQuery({ queryKey: [...QUERY_KEY, id], queryFn: () => api.content.banner(id) });
  const [dialog, setDialog] = useState<'edit' | 'delete' | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const [imageProblem, setImageProblem] = useState<'type' | 'size' | null>(null);

  const remove = useMutation({
    mutationFn: () => api.content.deleteBanner(id),
    onSuccess: () => {
      qc.removeQueries({ queryKey: [...QUERY_KEY, id] });
      void qc.invalidateQueries({ queryKey: QUERY_KEY });
      navigate('/content');
    },
  });
  const replace = useMutation({
    mutationFn: (file: File) => api.content.replaceBannerImage(id, file),
    onSuccess: (next) => {
      qc.setQueryData([...QUERY_KEY, id], next);
      void qc.invalidateQueries({ queryKey: QUERY_KEY });
      void qc.invalidateQueries({ queryKey: ['blob', 'banner', id] });
    },
  });

  if (q.isPending) return <Loading />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  const row = q.data;
  const text = (v: string | null) => v || <span className="text-ink-400">—</span>;

  return (
    <>
      <PageHeader icon={Megaphone} title={row.title_ar} subtitle={t(`content.banners.placements.${row.placement}`)}
        meta={<Badge dot tone={bannerTone[row.status]}>{t(`content.bannerStatus.${row.status}`)}</Badge>}
        actions={canManage ? (
          <>
            <Button size="sm" variant="danger" onClick={() => setDialog('delete')}>{t('ui.delete')}</Button>
            <Button size="sm" onClick={() => setDialog('edit')}>{t('ui.edit')}</Button>
          </>
        ) : undefined} />
      <div className={cn('grid gap-x-10 gap-y-6 py-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]', GUTTER)}>
        <div className="space-y-3">
          <ProtectedImage queryKey={['banner', id, row.updated_at ?? row.image_url]} load={() => api.content.bannerImage(id)}
            alt={row.title_ar} fit="contain" className="aspect-[16/7] w-full rounded-xl border border-line" />
          {canManage && (
            <>
              <input ref={fileInput} type="file" accept={IMAGE_ACCEPT} className="hidden" aria-label={t('content.banners.fields.image')}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (!file) return;
                  const problem = bannerImageProblem(file);
                  setImageProblem(problem);
                  replace.reset();
                  if (!problem) replace.mutate(file);
                }} />
              <div className="flex flex-wrap items-center gap-3">
                <Button size="sm" loading={replace.isPending} onClick={() => fileInput.current?.click()}>
                  <ImagePlus />{t('content.banners.replaceImage')}
                </Button>
                <span className="text-xs text-ink-500">{t('content.banners.imageHint')}</span>
              </div>
              {imageProblem && <p role="alert" className="text-xs text-red-700">{t(`content.banners.image_${imageProblem}`)}</p>}
              <FormError error={replace.error} />
            </>
          )}
        </div>
        <dl>
          <Prop label={langLabel(t, t('content.banners.fields.title'), 'en')}><span dir="ltr">{text(row.title_en)}</span></Prop>
          <Prop label={langLabel(t, t('content.banners.fields.subtitle'), 'ar')}>{text(row.subtitle_ar)}</Prop>
          <Prop label={langLabel(t, t('content.banners.fields.subtitle'), 'en')}><span dir="ltr">{text(row.subtitle_en)}</span></Prop>
          <Prop label={langLabel(t, t('content.banners.fields.cta'), 'ar')}>{text(row.cta_label_ar)}</Prop>
          <Prop label={langLabel(t, t('content.banners.fields.cta'), 'en')}><span dir="ltr">{text(row.cta_label_en)}</span></Prop>
          <Prop label={t('content.link')}><BannerLinkText link={row.link} /></Prop>
          <Prop label={t('content.startsAt')}>{fmtDateTime(row.starts_at)}</Prop>
          <Prop label={t('content.endsAt')}>{fmtDateTime(row.ends_at)}</Prop>
          <Prop label={t('content.banners.fields.active')}>{row.is_active ? t('ui.yes') : t('ui.no')}</Prop>
          <Prop label={t('content.banners.fields.order')}><span className="num">{row.display_order}</span></Prop>
          {row.updated_at && <Prop label={t('ui.updatedAt')}>{fmtDateTime(row.updated_at)}</Prop>}
        </dl>
      </div>
      <BackLink to="/content" />

      {dialog === 'edit' && <BannerEditor banner={row} onClose={() => setDialog(null)} />}
      <ConfirmDialog open={dialog === 'delete'} onClose={() => setDialog(null)} danger title={t('content.banners.deleteTitle')}
        description={t('content.banners.deleteHint')} confirmLabel={t('ui.delete')}
        loading={remove.isPending} error={remove.error} onConfirm={() => remove.mutate()} />
    </>
  );
}

function BannerLinkText({ link }: { link: Banner['link'] }) {
  const { t } = useTranslation();
  if (link.type === 'external' && link.url) {
    return <a href={link.url} target="_blank" rel="noreferrer noopener" dir="ltr" className="break-all text-brand-700 hover:underline">{link.url}</a>;
  }
  if (link.type === 'internal' && link.screen) {
    return (
      <span className="inline-flex flex-col items-end">
        <span>{t(`content.banners.screens.${link.screen}`)}</span>
        {link.target_id && <bdi className="num text-xs text-ink-500">{link.target_id}</bdi>}
      </span>
    );
  }
  return <span className="text-ink-500">{t('content.banners.linkTypes.none')}</span>;
}

/** Create (§25.4, multipart with the image) or edit (§25.5, JSON; the image is replaced on the detail page). */
function BannerEditor({ banner, onClose, onSaved }: { banner?: Banner; onClose: () => void; onSaved?: (b: Banner) => void }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const formId = useId();
  const [draft, setDraft] = useState<BannerDraft>(() => (banner ? bannerDraftOf(banner) : emptyBannerDraft()));
  const [image, setImage] = useState<File | null>(null);
  const [imageProblem, setImageProblem] = useState<'type' | 'size' | null>(null);
  const [preview, setPreview] = useState<string>();
  useEffect(() => {
    if (!image) { setPreview(undefined); return; }
    const url = URL.createObjectURL(image);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [image]);

  const save = useMutation({
    mutationFn: () => {
      const body = bannerPayload(draft, banner);
      return banner ? api.content.updateBanner(banner.id, body) : api.content.createBanner(body, image!);
    },
    onSuccess: (saved) => {
      qc.setQueryData([...QUERY_KEY, saved.id], saved);
      void qc.invalidateQueries({ queryKey: QUERY_KEY });
      if (onSaved) onSaved(saved);
      else onClose();
    },
  });
  const set = <K extends keyof BannerDraft>(key: K, value: BannerDraft[K]) => { save.reset(); setDraft((d) => ({ ...d, [key]: value })); };
  const periodInvalid = bannerPeriodInvalid(draft);
  const err = (...fields: string[]) => errorFor(save.error, ...fields);

  return (
    <Dialog open onClose={onClose} size="lg" title={banner ? t('content.banners.edit') : t('content.banners.create')}
      description={banner ? banner.title_ar : undefined}
      footer={
        <>
          <Button size="sm" variant="ghost" onClick={onClose}>{t('common.cancel')}</Button>
          <Button size="sm" variant="primary" type="submit" form={formId} loading={save.isPending}
            disabled={periodInvalid || (!banner && (!image || !!imageProblem))}>
            {banner ? t('ui.saveChanges') : t('ui.create')}
          </Button>
        </>
      }>
      <form id={formId} className="space-y-5" onSubmit={(e) => { e.preventDefault(); if (!periodInvalid) save.mutate(); }}>
        {!banner && (
          <Field label={t('content.banners.fields.image')} hint={t('content.banners.imageHint')}
            error={imageProblem ? t(`content.banners.image_${imageProblem}`) : err('image')}>
            <input type="file" accept={IMAGE_ACCEPT} required
              className="block w-full text-[13px] text-ink-700 file:me-3 file:h-8 file:cursor-pointer file:rounded-[10px] file:border file:border-line-strong file:bg-surface file:px-3 file:text-[13px] file:font-medium file:text-ink-900 hover:file:bg-ink-100/60"
              onChange={(e) => {
                const file = e.target.files?.[0] ?? null;
                const problem = file ? bannerImageProblem(file) : null;
                save.reset();
                setImageProblem(problem);
                setImage(problem ? null : file);
                if (problem) e.target.value = '';
              }} />
            {preview && <img src={preview} alt="" className="mt-2 aspect-[16/7] w-full rounded-xl border border-line bg-ink-100/50 object-contain" />}
          </Field>
        )}

        {(['title', 'subtitle', 'cta_label'] as const).map((f) => (
          <FormGrid key={f}>
            {LANGS.map((l) => {
              const key = `${f}_${l}` as const;
              return (
                <Field key={key} label={langLabel(t, t(`content.banners.fields.${f === 'cta_label' ? 'cta' : f}`), l)} error={err(key)}>
                  <TextInput {...langProps(l)} value={draft[key]} onChange={(e) => set(key, e.target.value)}
                    required={key === 'title_ar'} minLength={key === 'title_ar' ? 2 : undefined}
                    maxLength={f === 'title' ? 200 : f === 'subtitle' ? 300 : 60} />
                </Field>
              );
            })}
          </FormGrid>
        ))}

        <FormGrid>
          <Field label={t('content.placement')} error={err('placement')}>
            <Select required value={draft.placement} onChange={(e) => set('placement', e.target.value as BannerPlacement)}>
              {BANNER_PLACEMENTS.map((p) => <option key={p} value={p}>{t(`content.banners.placements.${p}`)}</option>)}
            </Select>
          </Field>
          <Field label={t('content.banners.fields.order')} hint={t('content.banners.orderHint')} error={err('display_order')}>
            <TextInput type="number" inputMode="numeric" min={0} max={100000} step={1} className="num"
              value={draft.display_order} onChange={(e) => set('display_order', e.target.value)} />
          </Field>
        </FormGrid>

        <FormGrid>
          <Field label={t('content.startsAt')} error={err('starts_at')}>
            <TextInput type="datetime-local" required className="num" value={draft.starts_at} onChange={(e) => set('starts_at', e.target.value)} />
          </Field>
          <Field label={t('content.endsAt')} error={periodInvalid ? t('content.banners.periodInvalid') : err('ends_at')}>
            <TextInput type="datetime-local" required className="num" min={draft.starts_at || undefined}
              value={draft.ends_at} onChange={(e) => set('ends_at', e.target.value)} />
          </Field>
        </FormGrid>

        <FormGrid>
          <Field label={t('content.banners.fields.linkType')} error={err('link_type')}>
            <Select value={draft.link_type} onChange={(e) => set('link_type', e.target.value as BannerLinkType)}>
              {BANNER_LINK_TYPES.map((type) => <option key={type} value={type}>{t(`content.banners.linkTypes.${type}`)}</option>)}
            </Select>
          </Field>
          {draft.link_type === 'internal' && (
            <Field label={t('content.banners.fields.screen')} error={err('link_screen')}>
              <Select required value={draft.link_screen} onChange={(e) => set('link_screen', e.target.value as BannerScreen | '')}>
                <option value="" disabled>{t('ui.choose')}</option>
                {BANNER_SCREENS.map((s) => <option key={s} value={s}>{t(`content.banners.screens.${s}`)}</option>)}
              </Select>
            </Field>
          )}
          {draft.link_type === 'external' && (
            <Field label={t('content.banners.fields.url')} hint={t('content.banners.urlHint')} error={err('link_url')}>
              <TextInput type="url" dir="ltr" required maxLength={2048} pattern="https://\S+" placeholder="https://"
                value={draft.link_url} onChange={(e) => set('link_url', e.target.value)} />
            </Field>
          )}
        </FormGrid>
        {draft.link_type === 'internal' && screenTakesTarget(draft.link_screen) && (
          <FormGrid>
            <Field label={t(`content.banners.target.${draft.link_screen === 'organization' ? 'organization' : 'listing'}`)}
              hint={t('content.banners.targetHint')} error={err('link_target_id')}>
              <TextInput dir="ltr" className="num" required pattern={UUID_PATTERN} placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
                value={draft.link_target_id} onChange={(e) => set('link_target_id', e.target.value)} />
            </Field>
          </FormGrid>
        )}

        <div>
          <Toggle checked={draft.is_active} onChange={(v) => set('is_active', v)}
            label={t('content.banners.fields.active')} hint={t('content.banners.activeHint')} />
          <ToggleError error={save.error} field="is_active" />
        </div>
        <FormError error={save.error} except={FIELDS} />
      </form>
    </Dialog>
  );
}
