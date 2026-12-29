import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { api } from '@/api';
import {
  ATTRIBUTE_DISPLAY_GROUPS, ATTRIBUTE_VALUE_TYPES, CREATABLE_REGION_KINDS,
  type AttributeDisplayGroup, type AttributeValueType, type CatalogRecord, type CatalogResource, type RegionKind,
} from '@/api/modules/settings';
import { Button } from '@/components/ui/Button';
import { Dialog, Field } from '@/components/ui/Dialog';
import { FormError, FormGrid, Select, TextArea, TextInput, Toggle, errorFor } from '@/components/ui/Form';
import { RegionPicker } from './RegionPicker';
import { recordName, useAttributeDefinitions } from './shared';

/** The editable fields of every catalog resource, as form strings. */
interface Draft {
  code: string;
  name_ar: string;
  name_en: string;
  label_ar: string;
  label_en: string;
  display_order: string;
  is_active: boolean;
  kind: RegionKind;
  parent_id: string;
  region_id: string;
  description: string;
  icon_key: string;
  value_type: AttributeValueType;
  display_group: AttributeDisplayGroup;
  unit: string;
  numeric_min: string;
  numeric_max: string;
  text_min_length: string;
  text_max_length: string;
  attribute_definition_id: string;
}
type Key = keyof Draft;

const text = (v: unknown) => (v === null || v === undefined ? '' : String(v));
/** "50.000000" → "50". */
const decimal = (v: unknown) => (v === null || v === undefined || v === '' ? '' : String(Number(v)));

function draftOf(r: CatalogRecord | null, defaults: { region_id?: string; attribute_definition_id?: string }): Draft {
  return {
    code: text(r?.code),
    name_ar: text(r?.name_ar), name_en: text(r?.name_en),
    label_ar: text(r?.label_ar), label_en: text(r?.label_en),
    display_order: text(r?.display_order),
    is_active: r?.is_active ?? true,
    kind: r?.kind ?? 'region',
    parent_id: text(r?.parent_id),
    region_id: text(r?.region_id ?? defaults.region_id),
    description: text(r?.description),
    icon_key: text(r?.icon_key),
    value_type: r?.value_type ?? 'text',
    display_group: r?.display_group ?? 'specification',
    unit: text(r?.unit),
    numeric_min: decimal(r?.numeric_min), numeric_max: decimal(r?.numeric_max),
    text_min_length: text(r?.text_min_length), text_max_length: text(r?.text_max_length),
    attribute_definition_id: text(r?.attribute_definition_id ?? defaults.attribute_definition_id),
  };
}

/** Limits an attribute may carry for its value type; sending another type's limit is a 422 on `value_type`. */
const TYPED_FIELDS: Record<AttributeValueType, Key[]> = {
  numeric: ['unit', 'numeric_min', 'numeric_max'],
  text: ['text_min_length', 'text_max_length'],
  select: [],
  boolean: [],
};

/** The fields sent for a resource (§12.2). A governorate's level and parent are reference data. */
function fieldsOf(resource: CatalogResource, d: Draft): Key[] {
  switch (resource) {
    case 'regions':
      return ['code', 'name_ar', 'name_en', ...(d.kind === 'governorate' ? [] : ['kind', 'parent_id'] as Key[]), 'display_order', 'is_active'];
    case 'neighborhoods':
      return ['code', 'region_id', 'name_ar', 'name_en', 'display_order', 'is_active'];
    case 'property-types':
      return ['code', 'name_ar', 'name_en', 'description', 'icon_key', 'display_order', 'is_active'];
    case 'property-purposes':
      return ['code', 'name_ar', 'name_en', 'display_order', 'is_active'];
    case 'attributes':
      return ['code', 'label_ar', 'label_en', 'value_type', 'display_group', 'icon_key', ...TYPED_FIELDS[d.value_type], 'is_active'];
    case 'attribute-options':
      return ['code', 'attribute_definition_id', 'label_ar', 'label_en', 'display_order', 'is_active'];
  }
}

const NUMBERS = new Set<Key>(['display_order', 'text_min_length', 'text_max_length', 'numeric_min', 'numeric_max']);
const NULLABLE = new Set<Key>(['parent_id', 'description', 'icon_key', 'unit']);

function apiValue(key: Key, d: Draft): unknown {
  const v = d[key];
  if (typeof v === 'boolean') return v;
  const s = v.trim();
  if (NUMBERS.has(key)) return s === '' ? null : Number(s);
  if (NULLABLE.has(key)) return s || null;
  return s;
}

const payload = (resource: CatalogResource, d: Draft) =>
  Object.fromEntries(fieldsOf(resource, d).map((k) => [k, apiValue(k, d)])) as Record<string, unknown>;

/**
 * Create or edit one catalog record (§12.2–12.3). A new record sends its filled fields; an
 * edit sends only what changed. The code is fixed once created (seeded rows are matched on it).
 */
export function CatalogDialog({ resource, record, defaults = {}, onClose, onSaved }: {
  resource: CatalogResource;
  record: CatalogRecord | null;
  /** Prefills for a new record (e.g. the region or attribute the list is filtered by). */
  defaults?: { region_id?: string; attribute_definition_id?: string };
  onClose: () => void;
  onSaved: () => void;
}) {
  const { t, i18n } = useTranslation();
  const [draft, setDraft] = useState(() => draftOf(record, defaults));
  const attributes = useAttributeDefinitions(resource === 'attribute-options');
  const isNew = record === null;
  const isGovernorate = record?.kind === 'governorate';
  const hasLabels = resource === 'attributes' || resource === 'attribute-options';
  const kinds: RegionKind[] = isGovernorate ? ['governorate'] : CREATABLE_REGION_KINDS;

  const changes = (): Record<string, unknown> => {
    const after = payload(resource, draft);
    if (isNew) return Object.fromEntries(Object.entries(after).filter(([, v]) => v !== null && v !== ''));
    const before = payload(resource, draftOf(record, {}));
    return Object.fromEntries(Object.entries(after).filter(([k, v]) =>
      JSON.stringify(v) !== JSON.stringify(before[k]) && !(k === 'display_order' && v === null)));
  };

  const save = useMutation({
    mutationFn: () => (isNew ? api.settings.createCatalog(resource, changes()) : api.settings.updateCatalog(resource, record.id, changes())),
    onSuccess: () => { onSaved(); onClose(); },
  });

  const set = <K extends Key>(key: K, value: Draft[K]) => { save.reset(); setDraft((d) => ({ ...d, [key]: value })); };
  const bind = (key: Key) => ({
    value: draft[key] as string,
    onChange: (e: { target: { value: string } }) => set(key, e.target.value),
  });
  const err = (key: Key) => errorFor(save.error, key);
  const shown: Key[] = [...fieldsOf(resource, draft), 'value_type'];

  const options = (attributes.data?.data ?? []).filter((a) => a.value_type === 'select' || a.id === draft.attribute_definition_id);

  return (
    <Dialog open onClose={onClose} size="lg"
      title={isNew ? t(`settings.form.create.${resource}`) : t('settings.form.edit', { name: recordName(record, i18n.language) })}
      description={t(`settings.catalogHint.${resource}`)}
      footer={
        <>
          <Button size="sm" variant="ghost" onClick={onClose}>{t('common.cancel')}</Button>
          <Button size="sm" variant="primary" type="submit" form="catalog-form" loading={save.isPending}>
            {isNew ? t('ui.create') : t('ui.saveChanges')}
          </Button>
        </>
      }>
      <form id="catalog-form" className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (!isNew && Object.keys(changes()).length === 0) { onClose(); return; }
          save.mutate();
        }}>
        <Field label={t('settings.form.code')} hint={isNew ? t('settings.form.codeHint') : t('settings.form.codeLocked')} error={err('code')}>
          <TextInput dir="ltr" required maxLength={80} pattern="[a-z0-9][a-z0-9_\-]*" autoComplete="off" disabled={!isNew} {...bind('code')} />
        </Field>

        {resource === 'regions' && (
          <>
            <Field label={t('settings.form.kind')} hint={isGovernorate ? t('settings.form.governorateLocked') : undefined} error={err('kind')}>
              <Select required disabled={isGovernorate} value={draft.kind} onChange={(e) => set('kind', e.target.value as RegionKind)}>
                {kinds.map((k) => <option key={k} value={k}>{t(`settings.kind.${k}`)}</option>)}
              </Select>
            </Field>
            {!isGovernorate && (
              <RegionPicker allowGovernorate required excludeId={record?.id} value={draft.parent_id}
                onChange={(id) => set('parent_id', id)} hint={t('settings.form.parentHint')} error={err('parent_id')} />
            )}
          </>
        )}

        {resource === 'neighborhoods' && (
          <RegionPicker required value={draft.region_id} onChange={(id) => set('region_id', id)} error={err('region_id')} />
        )}

        {resource === 'attribute-options' && (
          <Field label={t('settings.form.attribute')} hint={isNew ? t('settings.form.attributeHint') : t('settings.form.attributeLocked')} error={err('attribute_definition_id')}>
            <Select required disabled={!isNew || attributes.isPending} {...bind('attribute_definition_id')}>
              <option value="">{t('settings.mapping.chooseAttribute')}</option>
              {options.map((a) => <option key={a.id} value={a.id}>{recordName(a, i18n.language)} ({a.code})</option>)}
            </Select>
          </Field>
        )}

        <FormGrid>
          <Field label={t(hasLabels ? 'settings.form.labelAr' : 'settings.form.nameAr')} error={err(hasLabels ? 'label_ar' : 'name_ar')}>
            <TextInput dir="rtl" lang="ar" required maxLength={160} {...bind(hasLabels ? 'label_ar' : 'name_ar')} />
          </Field>
          <Field label={t(hasLabels ? 'settings.form.labelEn' : 'settings.form.nameEn')} error={err(hasLabels ? 'label_en' : 'name_en')}>
            <TextInput dir="ltr" lang="en" required maxLength={160} {...bind(hasLabels ? 'label_en' : 'name_en')} />
          </Field>
        </FormGrid>

        {resource === 'property-types' && (
          <>
            <Field label={`${t('settings.form.description')} ${t('ui.optional')}`} error={err('description')}>
              <TextArea maxLength={3000} {...bind('description')} />
            </Field>
            <Field label={`${t('settings.form.iconKey')} ${t('ui.optional')}`} hint={t('settings.form.iconKeyHint')} error={err('icon_key')}>
              <TextInput dir="ltr" maxLength={120} autoComplete="off" {...bind('icon_key')} />
            </Field>
          </>
        )}

        {resource === 'attributes' && (
          <>
            <FormGrid>
              <Field label={t('settings.form.valueType')} hint={t('settings.form.valueTypeHint')} error={err('value_type')}>
                <Select required value={draft.value_type} onChange={(e) => set('value_type', e.target.value as AttributeValueType)}>
                  {ATTRIBUTE_VALUE_TYPES.map((v) => <option key={v} value={v}>{t(`settings.valueType.${v}`)}</option>)}
                </Select>
              </Field>
              <Field label={t('settings.form.displayGroup')} error={err('display_group')}>
                <Select value={draft.display_group} onChange={(e) => set('display_group', e.target.value as AttributeDisplayGroup)}>
                  {ATTRIBUTE_DISPLAY_GROUPS.map((g) => <option key={g} value={g}>{t(`settings.displayGroup.${g}`)}</option>)}
                </Select>
              </Field>
            </FormGrid>
            <Field label={`${t('settings.form.iconKey')} ${t('ui.optional')}`} hint={t('settings.form.iconKeyHint')} error={err('icon_key')}>
              <TextInput dir="ltr" maxLength={60} pattern="[a-z0-9_.\-]+" autoComplete="off" {...bind('icon_key')} />
            </Field>
            {draft.value_type === 'numeric' && (
              <div className="grid gap-4 sm:grid-cols-3">
                <Field label={`${t('settings.form.unit')} ${t('ui.optional')}`} error={err('unit')}>
                  <TextInput maxLength={40} {...bind('unit')} />
                </Field>
                <Field label={`${t('settings.form.numericMin')} ${t('ui.optional')}`} error={err('numeric_min')}>
                  <TextInput type="number" step="any" dir="ltr" {...bind('numeric_min')} />
                </Field>
                <Field label={`${t('settings.form.numericMax')} ${t('ui.optional')}`} error={err('numeric_max')}>
                  <TextInput type="number" step="any" dir="ltr" min={draft.numeric_min || undefined} {...bind('numeric_max')} />
                </Field>
              </div>
            )}
            {draft.value_type === 'text' && (
              <FormGrid>
                <Field label={`${t('settings.form.textMin')} ${t('ui.optional')}`} error={err('text_min_length')}>
                  <TextInput type="number" step={1} min={0} max={10000} dir="ltr" {...bind('text_min_length')} />
                </Field>
                <Field label={`${t('settings.form.textMax')} ${t('ui.optional')}`} error={err('text_max_length')}>
                  <TextInput type="number" step={1} min={draft.text_min_length || 0} max={10000} dir="ltr" {...bind('text_max_length')} />
                </Field>
              </FormGrid>
            )}
          </>
        )}

        {resource !== 'attributes' && (
          <Field label={`${t('settings.form.order')} ${t('ui.optional')}`} hint={t('settings.form.orderHint')} error={err('display_order')}>
            <TextInput type="number" step={1} min={0} max={10000} dir="ltr" className="sm:w-40" {...bind('display_order')} />
          </Field>
        )}

        <Toggle checked={draft.is_active} onChange={(v) => set('is_active', v)} label={t('settings.form.active')} hint={t('settings.form.activeHint')} />
        <FormError error={save.error} except={shown} />
      </form>
    </Dialog>
  );
}
