import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Pencil, Plus } from 'lucide-react';
import { api } from '@/api';
import type { AttributeMapping, AttributeMappingInput, AttributeOverrides, CatalogRecord, PropertyTypeSchema } from '@/api/modules/settings';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Dialog, Field } from '@/components/ui/Dialog';
import { FormError, FormGrid, Select, TextInput, Toggle, errorFor } from '@/components/ui/Form';
import { ErrorState, Loading } from '@/components/ui/States';
import { ADMIN_CATALOG, recordName, useAttributeDefinitions } from './shared';

interface MappingDraft {
  attribute_definition_id: string;
  is_required: boolean;
  is_filterable: boolean;
  display_order: string;
  numeric_min: string;
  numeric_max: string;
  text_min_length: string;
  text_max_length: string;
}

const LIMITS = ['numeric_min', 'numeric_max', 'text_min_length', 'text_max_length'] as const;
const text = (v: unknown) => (v === null || v === undefined || v === '' ? '' : String(Number(v)));

function draftFrom(attributeId: string, pivot: AttributeMapping | null, nextOrder: number): MappingDraft {
  const o = pivot?.validation_overrides ?? {};
  return {
    attribute_definition_id: attributeId,
    is_required: pivot?.is_required ?? false,
    is_filterable: pivot?.is_filterable ?? false,
    display_order: String(pivot?.display_order ?? nextOrder),
    numeric_min: text(o.numeric_min), numeric_max: text(o.numeric_max),
    text_min_length: text(o.text_min_length), text_max_length: text(o.text_max_length),
  };
}

/** "0 – 50", "… – 120" or "—". */
function limitsLabel(o: AttributeOverrides | null | undefined): string {
  if (!o) return '—';
  const [min, max] = o.numeric_min !== undefined || o.numeric_max !== undefined
    ? [o.numeric_min, o.numeric_max] : [o.text_min_length, o.text_max_length];
  if ((min ?? null) === null && (max ?? null) === null) return '—';
  return `${text(min) || '…'} – ${text(max) || '…'}`;
}

/**
 * The attributes of one property type (§12.4), read from the staff route (inactive ones included;
 * older servers fall back to the public form schema). Saving upserts one attribute's mapping.
 */
export function AttributeMappingDialog({ type, canManage, onClose }: { type: CatalogRecord; canManage: boolean; onClose: () => void }) {
  const { t, i18n } = useTranslation();
  const qc = useQueryClient();
  const queryKey = [ADMIN_CATALOG, 'schema', type.id];
  const schema = useQuery({ queryKey, queryFn: () => api.settings.propertyTypeSchema(type.id) });
  const attributes = useAttributeDefinitions(canManage);
  const [draft, setDraft] = useState<MappingDraft | null>(null);

  const mapped = schema.data?.attributes ?? [];
  const nextOrder = mapped.reduce((n, a) => Math.max(n, a.pivot.display_order), 0) + 10;
  const choices = (attributes.data?.data ?? []).filter((a) => a.is_active);
  const chosen = draft ? choices.find((a) => a.id === draft.attribute_definition_id) ?? mapped.find((a) => a.id === draft.attribute_definition_id) : undefined;
  const existing = draft ? mapped.find((a) => a.id === draft.attribute_definition_id) : undefined;

  const save = useMutation({
    mutationFn: (input: AttributeMappingInput) => api.settings.mapPropertyTypeAttribute(type.id, input),
    onSuccess: (next) => {
      qc.setQueryData<PropertyTypeSchema>(queryKey, next);
      setDraft(null);
    },
  });

  const set = <K extends keyof MappingDraft>(key: K, value: MappingDraft[K]) => {
    save.reset();
    setDraft((d) => (d ? { ...d, [key]: value } : d));
  };
  const bind = (key: (typeof LIMITS)[number] | 'display_order') => ({
    value: draft?.[key] ?? '',
    onChange: (e: { target: { value: string } }) => set(key, e.target.value),
  });

  const submit = () => {
    if (!draft) return;
    const keys = chosen?.value_type === 'numeric' ? LIMITS.slice(0, 2) : chosen?.value_type === 'text' ? LIMITS.slice(2) : [];
    const overrides: AttributeOverrides = {};
    for (const k of keys) if (draft[k].trim() !== '') overrides[k] = Number(draft[k]);
    save.mutate({
      attribute_definition_id: draft.attribute_definition_id,
      is_required: draft.is_required,
      is_filterable: draft.is_filterable,
      display_order: Number(draft.display_order),
      validation_overrides: Object.keys(overrides).length ? overrides : null,
    });
  };

  const fields = ['attribute_definition_id', 'is_required', 'is_filterable', 'display_order', 'validation_overrides'];

  return (
    <Dialog open onClose={onClose} size="xl"
      title={t('settings.mapping.title', { name: recordName(type, i18n.language) })}
      description={draft ? (existing ? t('settings.mapping.edit') : t('settings.mapping.add')) : t('settings.mapping.hint')}
      footer={draft ? (
        <>
          <Button size="sm" variant="ghost" onClick={() => { save.reset(); setDraft(null); }}>{t('settings.mapping.back')}</Button>
          <Button size="sm" variant="primary" type="submit" form="mapping-form" loading={save.isPending}>{t('settings.mapping.save')}</Button>
        </>
      ) : (
        <>
          <Button size="sm" variant="ghost" onClick={onClose}>{t('common.close')}</Button>
          {canManage && schema.isSuccess && (
            <Button size="sm" variant="primary" onClick={() => setDraft(draftFrom('', null, nextOrder))}><Plus />{t('settings.mapping.add')}</Button>
          )}
        </>
      )}>
      {schema.isPending ? <Loading /> : schema.isError ? <ErrorState error={schema.error} onRetry={() => schema.refetch()} /> : draft ? (
        <form id="mapping-form" className="space-y-4" onSubmit={(e) => { e.preventDefault(); submit(); }}>
          <Field label={t('settings.mapping.attribute')} hint={existing ? t('settings.mapping.alreadyMapped') : undefined} error={errorFor(save.error, 'attribute_definition_id')}>
            <Select required disabled={attributes.isPending} value={draft.attribute_definition_id}
              onChange={(e) => {
                save.reset();
                const id = e.target.value;
                const mappedAttribute = mapped.find((a) => a.id === id);
                setDraft(draftFrom(id, mappedAttribute?.pivot ?? null, nextOrder));
              }}>
              <option value="">{t('settings.mapping.chooseAttribute')}</option>
              {choices.map((a) => (
                <option key={a.id} value={a.id}>
                  {recordName(a, i18n.language)} · {a.value_type ? t(`settings.valueType.${a.value_type}`) : ''}
                </option>
              ))}
            </Select>
          </Field>
          <FormGrid>
            <Toggle checked={draft.is_required} onChange={(v) => set('is_required', v)} label={t('settings.mapping.required')} hint={t('settings.mapping.requiredHint')} />
            <Toggle checked={draft.is_filterable} onChange={(v) => set('is_filterable', v)} label={t('settings.mapping.filterable')} hint={t('settings.mapping.filterableHint')} />
          </FormGrid>
          <Field label={t('settings.mapping.order')} hint={t('settings.mapping.orderHint')} error={errorFor(save.error, 'display_order')}>
            <TextInput type="number" required step={1} min={0} max={10000} dir="ltr" className="sm:w-40" {...bind('display_order')} />
          </Field>
          {(chosen?.value_type === 'numeric' || chosen?.value_type === 'text') && (
            <fieldset className="space-y-2">
              <legend className="text-[13px] font-medium text-ink-800">{t('settings.mapping.overrides')}</legend>
              <p className="text-xs text-ink-500">{t('settings.mapping.overridesHint')}</p>
              {chosen.value_type === 'numeric' ? (
                <FormGrid>
                  <Field label={t('settings.form.numericMin')} error={errorFor(save.error, 'validation_overrides.numeric_min')}>
                    <TextInput type="number" step="any" dir="ltr" placeholder={text(chosen.numeric_min)} {...bind('numeric_min')} />
                  </Field>
                  <Field label={t('settings.form.numericMax')} error={errorFor(save.error, 'validation_overrides.numeric_max')}>
                    <TextInput type="number" step="any" dir="ltr" placeholder={text(chosen.numeric_max)} {...bind('numeric_max')} />
                  </Field>
                </FormGrid>
              ) : (
                <FormGrid>
                  <Field label={t('settings.form.textMin')} error={errorFor(save.error, 'validation_overrides.text_min_length')}>
                    <TextInput type="number" step={1} min={0} max={10000} dir="ltr" placeholder={text(chosen.text_min_length)} {...bind('text_min_length')} />
                  </Field>
                  <Field label={t('settings.form.textMax')} error={errorFor(save.error, 'validation_overrides.text_max_length')}>
                    <TextInput type="number" step={1} min={0} max={10000} dir="ltr" placeholder={text(chosen.text_max_length)} {...bind('text_max_length')} />
                  </Field>
                </FormGrid>
              )}
              {errorFor(save.error, 'validation_overrides') && (
                <p role="alert" className="text-xs text-red-700">{errorFor(save.error, 'validation_overrides')}</p>
              )}
            </fieldset>
          )}
          <FormError error={save.error} except={fields} />
        </form>
      ) : mapped.length === 0 ? (
        <p className="py-8 text-center text-[13px] text-ink-500">{t('settings.mapping.empty')}</p>
      ) : (
        <div className="space-y-3">
          <div className="overflow-x-auto">
            <table className="w-full text-[13px]">
              <thead className="border-b border-line text-[11.5px] text-ink-500">
                <tr>
                  {(['attribute', 'type', 'required', 'filterable', 'order', 'overrides'] as const).map((c) => (
                    <th key={c} scope="col" className="whitespace-nowrap px-2 py-2 text-start font-medium">{t(`settings.mapping.cols.${c}`)}</th>
                  ))}
                  {canManage && <th scope="col" className="px-2 py-2"><span className="sr-only">{t('ui.actions')}</span></th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {mapped.map((a) => (
                  <tr key={a.id}>
                    <td className="px-2 py-2.5">
                      <span className="font-medium text-ink-950">{recordName(a, i18n.language)}</span>
                      <bdi dir="ltr" className="ms-2 text-xs text-ink-500">{a.code}</bdi>
                    </td>
                    <td className="px-2 py-2.5">{a.value_type ? t(`settings.valueType.${a.value_type}`) : '—'}</td>
                    <td className="px-2 py-2.5">{a.pivot.is_required ? <Badge tone="amber">{t('ui.yes')}</Badge> : t('ui.no')}</td>
                    <td className="px-2 py-2.5">{a.pivot.is_filterable ? <Badge tone="sky">{t('ui.yes')}</Badge> : t('ui.no')}</td>
                    <td className="num px-2 py-2.5">{a.pivot.display_order}</td>
                    <td className="num px-2 py-2.5"><bdi dir="ltr">{limitsLabel(a.pivot.validation_overrides)}</bdi></td>
                    {canManage && (
                      <td className="px-2 py-2.5 text-end">
                        <Button size="sm" variant="ghost" onClick={() => setDraft(draftFrom(a.id, a.pivot, nextOrder))}>
                          <Pencil />{t('ui.edit')}
                        </Button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-ink-500">{t('settings.mapping.inactiveNote')}</p>
        </div>
      )}
    </Dialog>
  );
}
