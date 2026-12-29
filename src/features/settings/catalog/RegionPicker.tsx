import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Field } from '@/components/ui/Dialog';
import { FormGrid, Select } from '@/components/ui/Form';
import { itemName, useRegionTree } from './shared';

/**
 * Governorate → region picker over the active regions. `value` is the chosen region id.
 * With `allowGovernorate` (a region's parent), the governorate itself is a valid choice
 * ("directly under the governorate"); otherwise it is offered only when the governorate has
 * no regions, or when it already is the stored value.
 */
export function RegionPicker({ value, onChange, allowGovernorate = false, excludeId, required, disabled, error, hint }: {
  value: string;
  onChange: (regionId: string) => void;
  allowGovernorate?: boolean;
  /** The region being edited: never offered as its own parent. */
  excludeId?: string;
  required?: boolean;
  disabled?: boolean;
  error?: string;
  hint?: string;
}) {
  const { t, i18n } = useTranslation();
  const tree = useRegionTree();
  const current = value ? tree.byId.get(value) : undefined;
  const [picked, setPicked] = useState<string | null>(null);
  const governorate = picked ?? (current ? current.parent_id ?? current.id : '');
  const governorateRecord = governorate ? tree.byId.get(governorate) : undefined;
  const children = governorate ? tree.childrenOf(governorate).filter((r) => r.id !== excludeId) : [];
  const offerGovernorate = !!governorate && (allowGovernorate || children.length === 0 || value === governorate);
  const unknown = !!value && !tree.isPending && !current;

  return (
    <FormGrid>
      <Field label={t('settings.picker.governorate')} hint={hint}>
        <Select value={governorate} required={required && !unknown} disabled={disabled || tree.isPending}
          onChange={(e) => {
            const next = e.target.value;
            setPicked(next);
            onChange(next && (allowGovernorate || tree.childrenOf(next).length === 0) ? next : '');
          }}>
          <option value="">{t('settings.picker.chooseGovernorate')}</option>
          {tree.governorates.filter((g) => g.id !== excludeId).map((g) => <option key={g.id} value={g.id}>{itemName(g, i18n.language)}</option>)}
        </Select>
      </Field>
      <Field label={t('settings.picker.region')} error={error}>
        <Select value={value} required={required} disabled={disabled || tree.isPending || (!governorate && !unknown)}
          onChange={(e) => onChange(e.target.value)}>
          <option value="">{t('settings.picker.chooseRegion')}</option>
          {offerGovernorate && governorateRecord && (
            <option value={governorate}>
              {allowGovernorate ? t('settings.picker.directly') : t('settings.picker.wholeGovernorate', { name: itemName(governorateRecord, i18n.language) })}
            </option>
          )}
          {children.map((r) => <option key={r.id} value={r.id}>{itemName(r, i18n.language)}</option>)}
          {unknown && <option value={value}>{t('settings.picker.unknown')}</option>}
        </Select>
      </Field>
    </FormGrid>
  );
}
