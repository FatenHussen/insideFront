import { useEffect, useState, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Plus, Trash2 } from 'lucide-react';
import { api } from '@/api';
import {
  CONSTRUCTION_STATUSES, CURRENCIES, DELIVERY_PRECISIONS, OPPORTUNITY_FILE_KINDS, OPPORTUNITY_KINDS, OPPORTUNITY_SECTORS,
  PROJECT_MEDIA_KINDS, PROJECT_PAYMENT_METHODS, RETURN_PERIODS, START_PRECISIONS, UNIT_AVAILABILITIES,
  type InvestmentOpportunity, type InvestmentProject, type OpportunityInput, type ProjectInput, type UnitInput,
} from '@/api/modules/investments';
import { Button } from '@/components/ui/Button';
import { Dialog, Field } from '@/components/ui/Dialog';
import { errorFor, FormError, FormGrid, Select, TextArea, TextInput, Toggle } from '@/components/ui/Form';
import { localName } from '@/lib/format';
import { useEnumLabel } from './investmentUi';

const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const PDF = 'application/pdf';
/** §30.6 / §30.14: 10240 KB per file. */
const FILE_MAX_BYTES = 10240 * 1024;
/** §30.8.1: 8192 KB per progress image, 1 to 10 images. */
const PROGRESS_IMAGE_MAX_BYTES = 8192 * 1024;
const MAX_PROGRESS_IMAGES = 10;
const MAX_UNITS = 200;

const PROJECT_FIELDS = [
  'name', 'description', 'region_id', 'neighborhood_id', 'address_line', 'current_status_note', 'construction_status',
  'completion_percentage', 'delivery_date', 'delivery_precision', 'payment_method', 'units',
];
const OPPORTUNITY_FIELDS = [
  'kind', 'sector', 'title', 'underlying_description', 'region_id', 'currency', 'total_cost_amount', 'minimum_participation_amount',
  'collection_closes_on', 'investment_starts_on', 'investment_starts_precision', 'expected_return_percentage',
  'expected_return_max_percentage', 'expected_return_note', 'return_period', 'return_is_estimated', 'funds_return_on', 'completion_percentage',
];

const LONG = 30 * 60_000;

function useRegions(regionId: string) {
  const regions = useQuery({ queryKey: ['catalog', 'regions'], queryFn: () => api.catalog.list('regions'), staleTime: LONG });
  const hoods = useQuery({
    queryKey: ['catalog', 'neighborhoods', regionId],
    queryFn: () => api.catalog.list('neighborhoods', { regionId }),
    enabled: !!regionId,
    staleTime: LONG,
  });
  return { regions: regions.data ?? [], neighborhoods: regionId ? hoods.data ?? [] : [] };
}

function FormDialog({ open, onClose, title, loading, disabled, onSubmit, children, submitLabel, size = 'lg' }: {
  open: boolean; onClose: () => void; title: string; loading: boolean; disabled?: boolean; onSubmit: () => void;
  children: ReactNode; submitLabel?: string; size?: 'md' | 'lg' | 'xl';
}) {
  const { t } = useTranslation();
  return (
    <Dialog open={open} onClose={onClose} title={title} size={size} footer={
      <>
        <Button size="sm" variant="ghost" onClick={onClose}>{t('common.cancel')}</Button>
        <Button size="sm" variant="primary" loading={loading} disabled={disabled} onClick={onSubmit}>{submitLabel ?? t('ui.saveChanges')}</Button>
      </>
    }>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (!disabled) onSubmit(); }}>{children}</form>
    </Dialog>
  );
}

type UnitRow = { unit_code: string; details: string; rooms: string; area_sqm: string; price_amount: string; price_currency: string; availability: string };

const unitRows = (p?: InvestmentProject): UnitRow[] => (p?.units ?? []).map((u) => ({
  unit_code: u.unit_code ?? '', details: u.details, rooms: u.rooms == null ? '' : String(u.rooms), area_sqm: u.area_sqm,
  price_amount: u.price.amount, price_currency: u.price.currency, availability: u.availability,
}));
const toUnits = (rows: UnitRow[]): UnitInput[] => rows.map((r) => ({
  unit_code: r.unit_code.trim() || null,
  details: r.details.trim(),
  rooms: r.rooms.trim() === '' ? null : Number(r.rooms),
  area_sqm: r.area_sqm.trim(),
  price_amount: r.price_amount.trim(),
  price_currency: r.price_currency,
  availability: r.availability,
}));

/** §30.4 / §30.5: create or edit an INSIDE project draft. Units are sent only when they changed (they get new ids). */
export function ProjectFormDialog({ project, open, onClose, onSaved }: {
  project?: InvestmentProject; open: boolean; onClose: () => void; onSaved: (p: InvestmentProject) => void;
}) {
  const { t } = useTranslation();
  const label = useEnumLabel();
  const qc = useQueryClient();
  const init = () => ({
    name: project?.name ?? '',
    description: project?.description ?? '',
    region_id: project?.location?.region?.id ?? '',
    neighborhood_id: project?.location?.neighborhood?.id ?? '',
    address_line: project?.location?.address_line ?? '',
    current_status_note: project?.current_status_note ?? '',
    construction_status: project?.construction_status ?? '',
    completion_percentage: project ? String(project.completion_percentage) : '0',
    delivery_date: project?.delivery_date ?? '',
    delivery_precision: project?.delivery_precision ?? 'day',
    payment_method: project?.payment_method ?? 'cash',
  });
  const [f, setF] = useState(init);
  const [units, setUnits] = useState<UnitRow[]>(() => unitRows(project));
  const { regions, neighborhoods } = useRegions(f.region_id);

  const save = useMutation({
    mutationFn: () => {
      const input: ProjectInput = {
        name: f.name.trim(),
        description: f.description.trim() || null,
        region_id: f.region_id,
        neighborhood_id: f.neighborhood_id || null,
        address_line: f.address_line.trim() || null,
        current_status_note: f.current_status_note.trim() || null,
        construction_status: f.construction_status || null,
        completion_percentage: Number(f.completion_percentage),
        delivery_date: f.delivery_date,
        delivery_precision: f.delivery_precision,
        payment_method: f.payment_method,
      };
      if (!project || JSON.stringify(units) !== JSON.stringify(unitRows(project))) input.units = toUnits(units);
      return project ? api.investments.updateProject(project.id, input) : api.investments.createProject(input);
    },
    onSuccess: (saved) => {
      void qc.invalidateQueries({ queryKey: ['investments', 'projects'] });
      onSaved(saved);
    },
  });
  useEffect(() => {
    if (!open) return;
    setF(init()); setUnits(unitRows(project)); save.reset();
  }, [open]);

  const set = (patch: Partial<ReturnType<typeof init>>) => setF((v) => ({ ...v, ...patch }));
  const setUnit = (i: number, patch: Partial<UnitRow>) => setUnits((rows) => rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const err = (field: string) => errorFor(save.error, field);
  const valid = f.name.trim().length >= 3 && !!f.region_id && !!f.delivery_date && f.completion_percentage !== '';

  return (
    <FormDialog open={open} onClose={onClose} size="xl" title={project ? t('investments.editProject') : t('investments.newProject')}
      loading={save.isPending} disabled={!valid} onSubmit={() => save.mutate()}>
      <Field label={t('investments.fields.name')} error={err('name')}>
        <TextInput required minLength={3} maxLength={200} value={f.name} onChange={(e) => set({ name: e.target.value })} />
      </Field>
      <Field label={`${t('investments.fields.description')} ${t('ui.optional')}`} error={err('description')}>
        <TextArea maxLength={5000} value={f.description} onChange={(e) => set({ description: e.target.value })} />
      </Field>
      <FormGrid>
        <Field label={t('investments.fields.region')} error={err('region_id')}>
          <Select required value={f.region_id} onChange={(e) => set({ region_id: e.target.value, neighborhood_id: '' })}>
            <option value="" disabled>{t('ui.choose')}</option>
            {regions.map((r) => <option key={r.id} value={r.id}>{localName(r)}</option>)}
          </Select>
        </Field>
        <Field label={`${t('investments.fields.neighborhood')} ${t('ui.optional')}`} error={err('neighborhood_id')}>
          <Select value={f.neighborhood_id} disabled={!f.region_id} onChange={(e) => set({ neighborhood_id: e.target.value })}>
            <option value="">{t('ui.none')}</option>
            {neighborhoods.map((n) => <option key={n.id} value={n.id}>{localName(n)}</option>)}
          </Select>
        </Field>
        <Field label={`${t('investments.fields.address')} ${t('ui.optional')}`} error={err('address_line')} className="sm:col-span-2">
          <TextInput maxLength={300} value={f.address_line} onChange={(e) => set({ address_line: e.target.value })} />
        </Field>
        <Field label={`${t('investments.fields.construction')} ${t('ui.optional')}`} error={err('construction_status')}>
          <Select value={f.construction_status} onChange={(e) => set({ construction_status: e.target.value })}>
            <option value="">{t('ui.none')}</option>
            {CONSTRUCTION_STATUSES.map((s) => <option key={s} value={s}>{label('construction', s)}</option>)}
          </Select>
        </Field>
        <Field label={t('investments.cols.completion')} error={err('completion_percentage')}>
          <TextInput type="number" required min={0} max={100} step={1} value={f.completion_percentage} onChange={(e) => set({ completion_percentage: e.target.value })} />
        </Field>
        <Field label={t('investments.fields.deliveryDate')} error={err('delivery_date')}>
          <TextInput type="date" required value={f.delivery_date} onChange={(e) => set({ delivery_date: e.target.value })} />
        </Field>
        <Field label={t('investments.fields.deliveryPrecision')} error={err('delivery_precision')}>
          <Select value={f.delivery_precision} onChange={(e) => set({ delivery_precision: e.target.value })}>
            {DELIVERY_PRECISIONS.map((s) => <option key={s} value={s}>{label('precision', s)}</option>)}
          </Select>
        </Field>
        <Field label={t('investments.fields.paymentMethod')} error={err('payment_method')}>
          <Select value={f.payment_method} onChange={(e) => set({ payment_method: e.target.value })}>
            {PROJECT_PAYMENT_METHODS.map((s) => <option key={s} value={s}>{label('payment', s)}</option>)}
          </Select>
        </Field>
      </FormGrid>
      <Field label={`${t('investments.fields.statusNote')} ${t('ui.optional')}`} error={err('current_status_note')}>
        <TextArea maxLength={2000} value={f.current_status_note} onChange={(e) => set({ current_status_note: e.target.value })} />
      </Field>

      <div className="space-y-3 border-t border-line pt-4">
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-[13.5px] font-semibold text-ink-950">{t('investments.sections.units')}</h3>
          {units.length < MAX_UNITS && (
            <Button size="sm" onClick={() => setUnits((rows) => [...rows, { unit_code: '', details: '', rooms: '', area_sqm: '', price_amount: '', price_currency: 'USD', availability: 'available' }])}>
              <Plus />{t('investments.addUnit')}
            </Button>
          )}
        </div>
        {project && <p className="text-xs text-ink-500">{t('investments.unitsReplaceWarning')}</p>}
        {errorFor(save.error, 'units') && !units.length && <p role="alert" className="text-xs text-red-700">{errorFor(save.error, 'units')}</p>}
        {units.map((u, i) => (
          <div key={i} className="grid grid-cols-2 items-start gap-2 rounded-lg border border-line p-3 md:grid-cols-[0.8fr_2fr_0.6fr_0.8fr_1fr_0.7fr_1fr_auto]">
            <Field label={t('investments.fields.unitCode')} error={err(`units.${i}.unit_code`)}>
              <TextInput maxLength={40} value={u.unit_code} onChange={(e) => setUnit(i, { unit_code: e.target.value })} />
            </Field>
            <Field label={t('investments.fields.details')} error={err(`units.${i}.details`)}>
              <TextInput required minLength={2} maxLength={500} value={u.details} onChange={(e) => setUnit(i, { details: e.target.value })} />
            </Field>
            <Field label={t('investments.fields.rooms')} error={err(`units.${i}.rooms`)}>
              <TextInput type="number" min={0} max={99} step={1} value={u.rooms} onChange={(e) => setUnit(i, { rooms: e.target.value })} />
            </Field>
            <Field label={t('investments.fields.area')} error={err(`units.${i}.area_sqm`)}>
              <TextInput type="number" required min={0.01} step={0.01} value={u.area_sqm} onChange={(e) => setUnit(i, { area_sqm: e.target.value })} />
            </Field>
            <Field label={t('investments.fields.price')} error={err(`units.${i}.price_amount`)}>
              <TextInput type="number" required min={0.0001} step={0.0001} value={u.price_amount} onChange={(e) => setUnit(i, { price_amount: e.target.value })} />
            </Field>
            <Field label={t('investments.fields.currency')} error={err(`units.${i}.price_currency`)}>
              <Select value={u.price_currency} onChange={(e) => setUnit(i, { price_currency: e.target.value })}>
                {CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </Select>
            </Field>
            <Field label={t('investments.fields.availability')} error={err(`units.${i}.availability`)}>
              <Select value={u.availability} onChange={(e) => setUnit(i, { availability: e.target.value })}>
                {UNIT_AVAILABILITIES.map((a) => <option key={a} value={a}>{label('status', a)}</option>)}
              </Select>
            </Field>
            <Button size="icon" variant="ghost" className="mt-6" aria-label={t('ui.remove')} title={t('ui.remove')}
              onClick={() => setUnits((rows) => rows.filter((_, j) => j !== i))}><Trash2 /></Button>
          </div>
        ))}
      </div>
      <FormError error={save.error} except={PROJECT_FIELDS} />
    </FormDialog>
  );
}

/** §30.12 / §30.13: create or edit an INSIDE opportunity draft. */
export function OpportunityFormDialog({ opportunity: o, open, onClose, onSaved }: {
  opportunity?: InvestmentOpportunity; open: boolean; onClose: () => void; onSaved: (o: InvestmentOpportunity) => void;
}) {
  const { t } = useTranslation();
  const label = useEnumLabel();
  const qc = useQueryClient();
  const init = () => ({
    kind: o?.kind ?? 'deal',
    sector: o?.sector ?? '',
    title: o?.title ?? '',
    underlying_description: o?.underlying_description ?? '',
    region_id: o?.region?.id ?? '',
    currency: o?.total_cost?.currency ?? 'USD',
    total_cost_amount: o?.total_cost?.amount ?? '',
    minimum_participation_amount: o?.minimum_participation?.amount ?? '',
    collection_closes_on: o?.collection_closes_on ?? '',
    investment_starts_on: o?.investment_starts_on ?? '',
    investment_starts_precision: o?.investment_starts_precision ?? 'day',
    expected_return_percentage: o?.expected_return?.percentage ?? '',
    expected_return_max_percentage: o?.expected_return?.max_percentage ?? '',
    expected_return_note: o?.expected_return?.note ?? '',
    return_period: o?.expected_return?.period ?? '',
    return_is_estimated: o?.expected_return?.is_estimated ?? true,
    funds_return_on: o?.funds_return_on ?? '',
    completion_percentage: o?.completion_percentage === undefined ? '0' : String(o.completion_percentage),
  });
  const [f, setF] = useState(init);
  const { regions } = useRegions('');

  const save = useMutation({
    mutationFn: () => {
      const input: OpportunityInput = {
        kind: f.kind,
        sector: f.sector || null,
        title: f.title.trim(),
        underlying_description: f.underlying_description.trim(),
        region_id: f.region_id || null,
        currency: f.currency,
        total_cost_amount: f.total_cost_amount.trim(),
        minimum_participation_amount: f.minimum_participation_amount.trim(),
        collection_closes_on: f.collection_closes_on,
        investment_starts_on: f.investment_starts_on,
        investment_starts_precision: f.investment_starts_precision,
        expected_return_percentage: f.expected_return_percentage.trim(),
        expected_return_max_percentage: f.expected_return_max_percentage.trim() || null,
        expected_return_note: f.expected_return_note.trim() || null,
        return_period: f.return_period || null,
        return_is_estimated: f.return_is_estimated,
        funds_return_on: f.funds_return_on,
        completion_percentage: Number(f.completion_percentage || 0),
      };
      return o ? api.investments.updateOpportunity(o.id, input) : api.investments.createOpportunity(input);
    },
    onSuccess: (saved) => {
      void qc.invalidateQueries({ queryKey: ['investments', 'opportunities'] });
      onSaved(saved);
    },
  });
  useEffect(() => {
    if (!open) return;
    setF(init()); save.reset();
  }, [open]);

  const set = (patch: Partial<ReturnType<typeof init>>) => setF((v) => ({ ...v, ...patch }));
  const err = (field: string) => errorFor(save.error, field);
  const datesOk = (!f.collection_closes_on || !f.investment_starts_on || f.collection_closes_on <= f.investment_starts_on)
    && (!f.funds_return_on || !f.investment_starts_on || f.funds_return_on > f.investment_starts_on);
  const amountsOk = !f.total_cost_amount || !f.minimum_participation_amount || Number(f.minimum_participation_amount) <= Number(f.total_cost_amount);
  const valid = f.title.trim().length >= 3 && f.underlying_description.trim().length >= 10 && !!f.total_cost_amount && !!f.minimum_participation_amount
    && !!f.collection_closes_on && !!f.investment_starts_on && !!f.funds_return_on && f.expected_return_percentage !== '' && datesOk && amountsOk;

  return (
    <FormDialog open={open} onClose={onClose} size="xl" title={o ? t('investments.editOpportunity') : t('investments.newOpportunity')}
      loading={save.isPending} disabled={!valid} onSubmit={() => save.mutate()}>
      <FormGrid>
        <Field label={t('investments.fields.kind')} error={err('kind')}>
          <Select value={f.kind} onChange={(e) => set({ kind: e.target.value })}>
            {OPPORTUNITY_KINDS.map((k) => <option key={k} value={k}>{label('oppKind', k)}</option>)}
          </Select>
        </Field>
        <Field label={`${t('investments.sector')} ${t('ui.optional')}`} error={err('sector')}>
          <Select value={f.sector} onChange={(e) => set({ sector: e.target.value })}>
            <option value="">{t('ui.none')}</option>
            {OPPORTUNITY_SECTORS.map((s) => <option key={s} value={s}>{label('sectors', s)}</option>)}
          </Select>
        </Field>
      </FormGrid>
      <Field label={t('investments.fields.title')} error={err('title')}>
        <TextInput required minLength={3} maxLength={200} value={f.title} onChange={(e) => set({ title: e.target.value })} />
      </Field>
      <Field label={t('investments.fields.underlying')} hint={t('investments.underlyingHint')} error={err('underlying_description')}>
        <TextArea required minLength={10} maxLength={5000} value={f.underlying_description} onChange={(e) => set({ underlying_description: e.target.value })} />
      </Field>
      <FormGrid>
        <Field label={`${t('investments.fields.region')} ${t('ui.optional')}`} error={err('region_id')}>
          <Select value={f.region_id} onChange={(e) => set({ region_id: e.target.value })}>
            <option value="">{t('ui.none')}</option>
            {regions.map((r) => <option key={r.id} value={r.id}>{localName(r)}</option>)}
          </Select>
        </Field>
        <Field label={t('investments.fields.currency')} error={err('currency')}>
          <Select value={f.currency} onChange={(e) => set({ currency: e.target.value })}>
            {CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </Select>
        </Field>
        <Field label={t('investments.fields.totalCost')} error={err('total_cost_amount')}>
          <TextInput type="number" required min={0.0001} step={0.0001} value={f.total_cost_amount} onChange={(e) => set({ total_cost_amount: e.target.value })} />
        </Field>
        <Field label={t('investments.fields.minimum')} error={err('minimum_participation_amount') ?? (amountsOk ? undefined : t('investments.orderErrors.minimum'))}>
          <TextInput type="number" required min={0.0001} step={0.0001} value={f.minimum_participation_amount} onChange={(e) => set({ minimum_participation_amount: e.target.value })} />
        </Field>
        <Field label={t('investments.fields.collectionCloses')} error={err('collection_closes_on') ?? (datesOk || f.collection_closes_on <= f.investment_starts_on ? undefined : t('investments.orderErrors.collection'))}>
          <TextInput type="date" required max={f.investment_starts_on || undefined} value={f.collection_closes_on} onChange={(e) => set({ collection_closes_on: e.target.value })} />
        </Field>
        <Field label={t('investments.fields.investmentStarts')} error={err('investment_starts_on')}>
          <TextInput type="date" required value={f.investment_starts_on} onChange={(e) => set({ investment_starts_on: e.target.value })} />
        </Field>
        <Field label={t('investments.fields.startPrecision')} error={err('investment_starts_precision')}>
          <Select value={f.investment_starts_precision} onChange={(e) => set({ investment_starts_precision: e.target.value })}>
            {START_PRECISIONS.map((p) => <option key={p} value={p}>{label('precision', p)}</option>)}
          </Select>
        </Field>
        <Field label={t('investments.fields.fundsReturn')} error={err('funds_return_on') ?? (!f.funds_return_on || !f.investment_starts_on || f.funds_return_on > f.investment_starts_on ? undefined : t('investments.orderErrors.funds'))}>
          <TextInput type="date" required min={f.investment_starts_on || undefined} value={f.funds_return_on} onChange={(e) => set({ funds_return_on: e.target.value })} />
        </Field>
        <Field label={t('investments.fields.expectedReturn')} error={err('expected_return_percentage')}>
          <TextInput type="number" required min={0} max={1000} step={0.01} value={f.expected_return_percentage} onChange={(e) => set({ expected_return_percentage: e.target.value })} />
        </Field>
        <Field label={`${t('investments.returnMaxPercentage')} ${t('ui.optional')}`} error={err('expected_return_max_percentage')}>
          <TextInput type="number" min={0} max={1000} step={0.01} value={f.expected_return_max_percentage} onChange={(e) => set({ expected_return_max_percentage: e.target.value })} />
        </Field>
        <Field label={`${t('investments.fields.returnPeriod')} ${t('ui.optional')}`} error={err('return_period')}>
          <Select value={f.return_period} onChange={(e) => set({ return_period: e.target.value })}>
            <option value="">{t('ui.none')}</option>
            {RETURN_PERIODS.map((p) => <option key={p} value={p}>{label('returnPeriod', p)}</option>)}
          </Select>
        </Field>
        <Field label={t('investments.cols.completion')} error={err('completion_percentage')}>
          <TextInput type="number" min={0} max={100} step={1} value={f.completion_percentage} onChange={(e) => set({ completion_percentage: e.target.value })} />
        </Field>
      </FormGrid>
      <Field label={`${t('investments.fields.returnNote')} ${t('ui.optional')}`} error={err('expected_return_note')}>
        <TextInput maxLength={500} value={f.expected_return_note} onChange={(e) => set({ expected_return_note: e.target.value })} />
      </Field>
      <Toggle checked={f.return_is_estimated} onChange={(v) => set({ return_is_estimated: v })} label={t('investments.fields.returnEstimated')} hint={t('investments.estimatedHint')} />
      <FormError error={save.error} except={OPPORTUNITY_FIELDS} />
    </FormDialog>
  );
}

/** A picked file checked against the route's types and size before upload. */
function FilePicker({ accept, value, onChange, error, label, multiple }: {
  accept: string[]; value: File[]; onChange: (files: File[]) => void; error?: string; label: string; multiple?: boolean;
}) {
  return (
    <Field label={label} error={error}>
      <input type="file" accept={accept.join(',')} multiple={multiple}
        className="block w-full text-[13px] file:me-3 file:rounded-lg file:border file:border-line-strong file:bg-surface file:px-3 file:py-1.5 file:text-[13px]"
        onChange={(e) => onChange(Array.from(e.target.files ?? []))} />
      {value.length > 0 && <span className="block text-xs text-ink-500">{value.map((f) => f.name).join('، ')}</span>}
    </Field>
  );
}

/** §30.6: one file for an INSIDE draft (PDF only for plans). */
export function ProjectMediaDialog({ projectId, open, onClose }: { projectId: string; open: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const label = useEnumLabel();
  const qc = useQueryClient();
  const [kind, setKind] = useState<string>('current_state');
  const [files, setFiles] = useState<File[]>([]);
  const accept = kind === 'plan' ? [...IMAGE_TYPES, PDF] : IMAGE_TYPES;
  const file = files[0];
  const local = file && !accept.includes(file.type) ? t('investments.fileType') : file && file.size > FILE_MAX_BYTES ? t('investments.fileSize', { mb: 10 }) : undefined;
  const save = useMutation({
    mutationFn: () => api.investments.addProjectMedia(projectId, kind, file!),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['investments', 'projects'] }); onClose(); },
  });
  useEffect(() => { if (open) { setKind('current_state'); setFiles([]); save.reset(); } }, [open]);
  return (
    <FormDialog open={open} onClose={onClose} size="md" title={t('investments.uploadMedia')} submitLabel={t('ui.upload')}
      loading={save.isPending} disabled={!file || !!local} onSubmit={() => save.mutate()}>
      <Field label={t('investments.mediaKindLabel')} error={errorFor(save.error, 'kind')}>
        <Select value={kind} onChange={(e) => setKind(e.target.value)}>
          {PROJECT_MEDIA_KINDS.map((k) => <option key={k} value={k}>{label('mediaKind', k)}</option>)}
        </Select>
      </Field>
      <FilePicker label={t('investments.fields.file')} accept={accept} value={files} onChange={setFiles} error={errorFor(save.error, 'file') ?? local} />
      <p className="text-xs text-ink-500">{t('investments.mediaHint')}</p>
      <FormError error={save.error} except={['kind', 'file']} />
    </FormDialog>
  );
}

/** §30.14: one file for an INSIDE opportunity draft; images are public by default, documents private. */
export function OpportunityFileDialog({ opportunityId, open, onClose }: { opportunityId: string; open: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const label = useEnumLabel();
  const qc = useQueryClient();
  const [kind, setKind] = useState<string>('image');
  const [isPublic, setIsPublic] = useState(true);
  const [files, setFiles] = useState<File[]>([]);
  const accept = kind === 'document' ? [PDF, ...IMAGE_TYPES] : IMAGE_TYPES;
  const file = files[0];
  const local = file && !accept.includes(file.type) ? t('investments.fileType') : file && file.size > FILE_MAX_BYTES ? t('investments.fileSize', { mb: 10 }) : undefined;
  const save = useMutation({
    mutationFn: () => api.investments.addOpportunityFile(opportunityId, kind, file!, isPublic),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['investments', 'opportunities'] }); onClose(); },
  });
  useEffect(() => { if (open) { setKind('image'); setIsPublic(true); setFiles([]); save.reset(); } }, [open]);
  return (
    <FormDialog open={open} onClose={onClose} size="md" title={t('investments.uploadFile')} submitLabel={t('ui.upload')}
      loading={save.isPending} disabled={!file || !!local} onSubmit={() => save.mutate()}>
      <Field label={t('investments.fields.kindLabel')} error={errorFor(save.error, 'kind')}>
        <Select value={kind} onChange={(e) => { setKind(e.target.value); setIsPublic(e.target.value === 'image'); }}>
          {OPPORTUNITY_FILE_KINDS.map((k) => <option key={k} value={k}>{label('fileKind', k)}</option>)}
        </Select>
      </Field>
      <FilePicker label={t('investments.fields.file')} accept={accept} value={files} onChange={setFiles} error={errorFor(save.error, 'file') ?? local} />
      <Toggle checked={isPublic} onChange={setIsPublic} label={t('investments.fields.isPublic')} />
      <FormError error={save.error} except={['kind', 'file', 'is_public']} />
    </FormDialog>
  );
}

/** §30.8.1: progress of a published INSIDE project, approved at once. A decrease needs confirmation and a reason. */
export function ProgressUpdateDialog({ project, open, onClose }: { project: InvestmentProject; open: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [percentage, setPercentage] = useState('');
  const [note, setNote] = useState('');
  const [images, setImages] = useState<File[]>([]);
  const [confirmDecrease, setConfirmDecrease] = useState(false);
  const [decreaseReason, setDecreaseReason] = useState('');
  const pct = Number(percentage);
  const decrease = percentage !== '' && pct < project.completion_percentage;
  const badImage = images.find((f) => !IMAGE_TYPES.includes(f.type) || f.size > PROGRESS_IMAGE_MAX_BYTES);
  const local = images.length > MAX_PROGRESS_IMAGES ? t('investments.tooManyImages', { n: MAX_PROGRESS_IMAGES })
    : badImage ? t('investments.imageInvalid', { name: badImage.name, mb: 8 }) : undefined;
  const save = useMutation({
    mutationFn: () => api.investments.addProgressUpdate(project.id, {
      percentage: pct,
      note: note.trim(),
      images,
      confirm_decrease: decrease ? confirmDecrease : undefined,
      decrease_reason: decrease ? decreaseReason.trim() : undefined,
    }),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['investments', 'projects'] }); onClose(); },
  });
  useEffect(() => {
    if (!open) return;
    setPercentage(''); setNote(''); setImages([]); setConfirmDecrease(false); setDecreaseReason(''); save.reset();
  }, [open]);
  const valid = percentage !== '' && pct >= 0 && pct <= 100 && Number.isInteger(pct) && note.trim().length >= 3 && images.length >= 1 && !local
    && (!decrease || (confirmDecrease && decreaseReason.trim().length >= 3));
  return (
    <FormDialog open={open} onClose={onClose} title={t('investments.addProgress')} submitLabel={t('ui.publish')}
      loading={save.isPending} disabled={!valid} onSubmit={() => save.mutate()}>
      <p className="text-[13px] text-ink-600">{t('investments.progressHint')} {t('investments.currentPercentage', { n: project.completion_percentage })}</p>
      <Field label={t('investments.cols.completion')} error={errorFor(save.error, 'percentage')}>
        <TextInput type="number" required min={0} max={100} step={1} value={percentage} onChange={(e) => setPercentage(e.target.value)} />
      </Field>
      <Field label={t('investments.fields.note')} error={errorFor(save.error, 'note')}>
        <TextArea required minLength={3} maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)} />
      </Field>
      <FilePicker label={t('investments.fields.images')} accept={IMAGE_TYPES} multiple value={images} onChange={setImages}
        error={errorFor(save.error, 'images') ?? local} />
      {decrease && (
        <div className="space-y-3 rounded-lg border border-red-100 bg-red-100/30 p-3">
          <Toggle checked={confirmDecrease} onChange={setConfirmDecrease} label={t('investments.fields.confirmDecrease')} hint={t('investments.decreaseHint', { n: project.completion_percentage })} />
          <Field label={t('investments.fields.decreaseReason')} error={errorFor(save.error, 'decrease_reason', 'confirm_decrease')}>
            <TextArea minLength={3} maxLength={1000} value={decreaseReason} onChange={(e) => setDecreaseReason(e.target.value)} />
          </Field>
        </div>
      )}
      <FormError error={save.error} except={['percentage', 'note', 'images', 'decrease_reason', 'confirm_decrease']} />
    </FormDialog>
  );
}
