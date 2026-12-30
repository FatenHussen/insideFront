import { useEffect, useState } from 'react';
import { useBlocker } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Check } from 'lucide-react';
import { api } from '@/api';
import { CURRENCIES, FURNISHING } from '@/api/modules/listingEntry';
import { errorMessage } from '@/api/errors';
import { RegionPicker } from '@/features/settings/catalog/RegionPicker';
import { recordName } from '@/features/settings/catalog/shared';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Field } from '@/components/ui/Dialog';
import { errorFor, FormGrid, Select, TextArea, TextInput } from '@/components/ui/Form';
import { ActionBar, GUTTER, Section, SectionHeader } from '@/components/ui/Section';
import { ErrorState, Loading } from '@/components/ui/States';
import { localName } from '@/lib/format';
import { cn } from '@/lib/cn';
import { TEXT_MAX, changesOf, formFrom, hasDraft, limitsOf, problemsOf, workingRevision, type DetailField, type Problems, type SchemaAttribute, type Step } from './draft';
import { EntryError, useCatalogList, useStoreListing, useTypeAttributes, type StepProps } from './shared';

/** Step 2 waits for the type's attributes, so the form and its checks always know them. */
export function DetailsStep(props: StepProps) {
  const payload = workingRevision(props.listing)?.payload ?? {};
  const { q, attributes } = useTypeAttributes(String(payload.property_type_id ?? ''));
  if (q.isPending) return <Loading />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  return <DetailsForm {...props} payload={payload} attributes={attributes} />;
}

/** Only changed fields are sent (§21.10.2); moving to another step saves first. */
function DetailsForm({ listing, go, payload, attributes }: StepProps & { payload: Record<string, unknown>; attributes: SchemaAttribute[] }) {
  const { t, i18n } = useTranslation();
  const store = useStoreListing();
  const [form, setForm] = useState(() => formFrom(payload));
  const [problems, setProblems] = useState<Problems>({});
  const [justSaved, setJustSaved] = useState(false);

  const changes = changesOf(form, payload, attributes);
  const dirty = JSON.stringify({ ...form }) !== JSON.stringify(formFrom(payload)) && (Object.keys(changes).length > 0 || Object.keys(problemsOf(form, payload, attributes, false)).length > 0);
  const save = useMutation({
    mutationFn: (_then: Step | null) => api.listingEntry.updateDraft(listing.id, changes),
    onSuccess: (l, then) => { store(l); if (then) go(then); else setJustSaved(true); },
  });

  const blocker = useBlocker(({ currentLocation, nextLocation }) => dirty && currentLocation.pathname !== nextLocation.pathname);
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const submit = (then: Step | null) => {
    const found = problemsOf(form, payload, attributes, then === 'images');
    setProblems(found);
    if (Object.keys(found).length) {
      requestAnimationFrame(() => document.querySelector('form [role="alert"]')?.scrollIntoView({ block: 'center', behavior: 'smooth' }));
      return;
    }
    // Going on from a published version always saves, which opens the draft the photos step works on.
    if (then && Object.keys(changes).length === 0 && (then === 'publisher' || hasDraft(listing))) go(then);
    else save.mutate(then);
  };

  const touched = (field: string) => {
    setJustSaved(false);
    setProblems(({ [field]: _fixed, ...rest }) => rest);
    if (save.error) save.reset();
  };
  const set = (field: DetailField, value: string) => { touched(field); setForm((f) => ({ ...f, [field]: value })); };
  const setAttribute = (id: string, value: string) => { touched(`attributes.${id}`); setForm((f) => ({ ...f, attributes: { ...f.attributes, [id]: value } })); };
  const errorOf = (field: string) => {
    const p = problems[field];
    return p ? t(`listingEntry.invalid.${p.key}`, { min: p.min, max: p.max }) : errorFor(save.error, field);
  };
  const required = (label: string) => t('listingEntry.details.required', { label });
  const number = (field: 'rooms' | 'floor' | 'bathrooms' | 'area_sqm', label: string) => (
    <Field label={label} error={errorOf(field)}>
      <TextInput inputMode={field === 'floor' ? 'text' : 'numeric'} dir="ltr" className="num" value={form[field]} onChange={(e) => set(field, e.target.value)} />
    </Field>
  );

  const types = useCatalogList('property-types');
  const type = types.data?.find((x) => x.id === payload.property_type_id);
  const hoods = useQuery({
    queryKey: ['catalog', 'neighborhoods', form.region_id],
    queryFn: () => api.catalog.list('neighborhoods', { regionId: form.region_id }),
    enabled: !!form.region_id,
    staleTime: 30 * 60_000,
  });
  const hoodRows = form.region_id ? hoods.data ?? [] : [];
  const body = cn('max-w-3xl space-y-4 pb-6', GUTTER);

  return (
    <form noValidate onSubmit={(e) => { e.preventDefault(); submit('images'); }}>
      <Section>
        <SectionHeader title={t('listingEntry.details.place')} />
        <div className={body}>
          <RegionPicker value={form.region_id} error={errorOf('region_id')}
            onChange={(id) => { set('region_id', id); if (id !== form.region_id) set('neighborhood_id', ''); }} />
          <FormGrid>
            <Field label={t('review.fields.neighborhood_id')} error={errorOf('neighborhood_id') ?? (hoods.isError ? errorMessage(hoods.error) : undefined)}>
              <Select value={form.neighborhood_id} disabled={!form.region_id || hoods.isPending} onChange={(e) => set('neighborhood_id', e.target.value)}>
                <option value="">{form.region_id && hoods.isPending ? t('common.loading') : t('listingEntry.details.noNeighborhood')}</option>
                {hoodRows.map((h) => <option key={h.id} value={h.id}>{localName(h)}</option>)}
                {form.neighborhood_id && hoods.isSuccess && !hoodRows.some((h) => h.id === form.neighborhood_id) && <option value={form.neighborhood_id}>{form.neighborhood_id}</option>}
              </Select>
            </Field>
            <Field label={t('review.fields.address_line')} error={errorOf('address_line')}>
              <TextInput value={form.address_line} maxLength={TEXT_MAX.address_line} onChange={(e) => set('address_line', e.target.value)} />
            </Field>
          </FormGrid>
        </div>
      </Section>

      <Section>
        <SectionHeader title={t('listingEntry.details.price')} />
        <FormGrid className={body.replace('space-y-4', '')}>
          <Field label={required(t('review.fields.price_amount'))} error={errorOf('price_amount')}>
            <TextInput inputMode="decimal" dir="ltr" className="num" value={form.price_amount} onChange={(e) => set('price_amount', e.target.value)} />
          </Field>
          <Field label={required(t('review.fields.price_currency'))} error={errorOf('price_currency')}>
            <Select value={form.price_currency} onChange={(e) => set('price_currency', e.target.value)}>
              <option value="" disabled>{t('listingEntry.details.chooseCurrency')}</option>
              {CURRENCIES.map((c) => <option key={c} value={c}>{t(`listingEntry.details.currencies.${c}`)}</option>)}
            </Select>
          </Field>
        </FormGrid>
      </Section>

      <Section>
        <SectionHeader title={t('listingEntry.details.specs')} />
        <FormGrid className={body.replace('space-y-4', '')}>
          {number('area_sqm', t('listingEntry.details.areaUnit'))}
          {number('rooms', t('review.fields.rooms'))}
          {number('bathrooms', t('review.fields.bathrooms'))}
          {number('floor', t('review.fields.floor'))}
          <Field label={t('review.fields.furnishing')} error={errorOf('furnishing')}>
            <Select value={form.furnishing} onChange={(e) => set('furnishing', e.target.value)}>
              <option value="">{t('listingEntry.details.unspecified')}</option>
              {FURNISHING.map((f) => <option key={f} value={f}>{t(`review.furnishing.${f}`)}</option>)}
            </Select>
          </Field>
        </FormGrid>
      </Section>

      {attributes.length > 0 && (
        <Section>
          <SectionHeader title={t('listingEntry.details.attributes', { type: type ? localName(type) : t('review.fields.property_type_id') })} />
          <FormGrid className={body.replace('space-y-4', '')}>
            {attributes.map((a) => (
              <AttributeField key={a.id} attribute={a} lang={i18n.language} value={form.attributes[a.id] ?? ''}
                onChange={(v) => setAttribute(a.id, v)} error={errorOf(`attributes.${a.id}`)} />
            ))}
          </FormGrid>
        </Section>
      )}

      <Section>
        <SectionHeader title={t('listingEntry.details.text')} />
        <div className={body}>
          <FormGrid>
            <Field label={t('review.fields.title_ar')} hint={t('listingEntry.details.titleHint')} error={errorOf('title_ar')}>
              <TextInput dir="rtl" value={form.title_ar} maxLength={TEXT_MAX.title_ar} onChange={(e) => set('title_ar', e.target.value)} />
            </Field>
            <Field label={t('review.fields.title_en')} error={errorOf('title_en')}>
              <TextInput dir="ltr" value={form.title_en} maxLength={TEXT_MAX.title_en} onChange={(e) => set('title_en', e.target.value)} />
            </Field>
          </FormGrid>
          <Field label={t('review.fields.description')} error={errorOf('description')}>
            <TextArea dir="auto" rows={5} value={form.description} maxLength={TEXT_MAX.description} onChange={(e) => set('description', e.target.value)} />
          </Field>
        </div>
      </Section>

      <ActionBar>
        <div className="me-auto">
          <EntryError error={save.error} publisher={listing.publisher_type} except={Object.keys(form)} />
          {justSaved && !dirty && <p role="status" className="flex items-center gap-1.5 text-[13px] text-green-700"><Check className="size-4" aria-hidden />{t('listingEntry.saved')}</p>}
        </div>
        <Button variant="ghost" disabled={save.isPending} onClick={() => submit('publisher')}>{t('listingEntry.back')}</Button>
        <Button loading={save.isPending && save.variables === null} disabled={save.isPending || !dirty} onClick={() => submit(null)}>{t('listingEntry.save')}</Button>
        <Button type="submit" variant="primary" loading={save.isPending && save.variables === 'images'} disabled={save.isPending}>{t('listingEntry.next')}</Button>
      </ActionBar>

      <ConfirmDialog open={blocker.state === 'blocked'} onClose={() => blocker.reset?.()} onConfirm={() => blocker.proceed?.()} danger
        title={t('listingEntry.leave.title')} description={t('listingEntry.leave.hint')} confirmLabel={t('listingEntry.leave.confirm')} />
    </form>
  );
}

function AttributeField({ attribute: a, lang, value, onChange, error }: {
  attribute: SchemaAttribute; lang: string; value: string; onChange: (v: string) => void; error?: string;
}) {
  const { t } = useTranslation();
  const name = recordName(a, lang) + (a.unit ? ` (${String(a.unit)})` : '');
  const label = a.pivot.is_required ? t('listingEntry.details.required', { label: name }) : name;
  const { min, max, maxLength } = limitsOf(a);
  const hint = a.value_type === 'numeric' && min !== undefined && max !== undefined ? t('listingEntry.invalid.range', { min, max }) : undefined;
  const options = a.value_type === 'boolean'
    ? [{ id: 'true', label: t('ui.yes') }, { id: 'false', label: t('ui.no') }]
    : a.options.map((o) => ({ id: o.id, label: recordName(o, lang) }));
  return (
    <Field label={label} hint={hint} error={error}>
      {a.value_type === 'select' || a.value_type === 'boolean' ? (
        <Select value={options.some((o) => o.id === value) ? value : ''} onChange={(e) => onChange(e.target.value)}>
          <option value="">{t('listingEntry.details.unspecified')}</option>
          {options.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
        </Select>
      ) : a.value_type === 'numeric'
        ? <TextInput inputMode="decimal" dir="ltr" className="num" value={value} onChange={(e) => onChange(e.target.value)} />
        : <TextInput dir="auto" value={value} maxLength={maxLength} onChange={(e) => onChange(e.target.value)} />}
    </Field>
  );
}
