import { useId, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Info } from 'lucide-react';
import { api } from '@/api';
import type { Package, PackageVersion, PackageVersionInput } from '@/api/modules/commerce';
import { Dialog, Field } from '@/components/ui/Dialog';
import { Button } from '@/components/ui/Button';
import { errorFor, FormError, FormGrid, Select, TextArea, TextInput, Toggle } from '@/components/ui/Form';
import { Banner } from '@/components/ui/Section';
import { trimDecimal } from '../shared/forms';

/**
 * Create or edit a package's identity (§13.2–13.3). Mount it only while open: each opening
 * starts from the package's current values.
 */
export function PackageDialog({ pkg, onClose, onSaved }: { pkg?: Package; onClose: () => void; onSaved?: (saved: Package) => void }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const formId = useId();
  const [code, setCode] = useState('');
  const [nameAr, setNameAr] = useState(pkg?.name_ar ?? '');
  const [nameEn, setNameEn] = useState(pkg?.name_en ?? '');
  const [order, setOrder] = useState(pkg ? String(pkg.display_order) : '');
  const [active, setActive] = useState(pkg?.is_active ?? true);

  const mut = useMutation({
    mutationFn: () => {
      const fields = {
        name_ar: nameAr.trim(),
        name_en: nameEn.trim(),
        is_active: active,
        ...(order.trim() !== '' ? { display_order: Number(order) } : {}),
      };
      return pkg ? api.commerce.updatePackage(pkg.id, fields) : api.commerce.createPackage({ code: code.trim(), ...fields });
    },
    onSuccess: (saved) => {
      void qc.invalidateQueries({ queryKey: ['packages'] });
      onSaved?.(saved);
      onClose();
    },
  });
  const fields = ['code', 'name_ar', 'name_en', 'display_order', 'is_active'];

  return (
    <Dialog open onClose={onClose} title={pkg ? t('commerce.packages.edit') : t('commerce.packages.create')} footer={
      <>
        <Button size="sm" variant="ghost" onClick={onClose}>{t('common.cancel')}</Button>
        <Button size="sm" variant="primary" type="submit" form={formId} loading={mut.isPending}>{t('common.save')}</Button>
      </>
    }>
      <form id={formId} className="space-y-4" onSubmit={(e) => { e.preventDefault(); mut.mutate(); }}>
        {!pkg && (
          <Field label={t('commerce.packages.code')} hint={t('commerce.packages.codeHint')} error={errorFor(mut.error, 'code')}>
            <TextInput dir="ltr" autoFocus required minLength={2} maxLength={64} pattern="[a-z0-9_]+" value={code}
              onChange={(e) => setCode(e.target.value.toLowerCase())} />
          </Field>
        )}
        <FormGrid>
          <Field label={t('commerce.packages.nameAr')} error={errorFor(mut.error, 'name_ar')}>
            <TextInput dir="rtl" lang="ar" required minLength={2} maxLength={255} value={nameAr} onChange={(e) => setNameAr(e.target.value)} />
          </Field>
          <Field label={t('commerce.packages.nameEn')} error={errorFor(mut.error, 'name_en')}>
            <TextInput dir="ltr" lang="en" required minLength={2} maxLength={255} value={nameEn} onChange={(e) => setNameEn(e.target.value)} />
          </Field>
        </FormGrid>
        <Field label={`${t('commerce.packages.displayOrder')} ${t('ui.optional')}`} hint={t('commerce.packages.displayOrderHint')} error={errorFor(mut.error, 'display_order')}>
          <TextInput type="number" inputMode="numeric" min={0} max={65535} step={1} value={order} onChange={(e) => setOrder(e.target.value)} />
        </Field>
        <Toggle checked={active} onChange={setActive} label={t('commerce.packages.isActive')} hint={t('commerce.packages.deactivateHint')} />
        <FormError error={mut.error} except={fields} />
      </form>
    </Dialog>
  );
}

interface VersionForm {
  name_ar: string; name_en: string;
  tagline_ar: string; tagline_en: string;
  description_ar: string; description_en: string;
  price_amount: string;
  duration_days: string; listing_limit: string; featured_credit: string; social_publication_quota: string;
  includes_verified_badge: boolean; includes_search_priority: boolean; trial_available: boolean;
}

const formOf = (v?: PackageVersion): VersionForm => ({
  name_ar: v?.name_ar ?? '', name_en: v?.name_en ?? '',
  tagline_ar: v?.tagline_ar ?? '', tagline_en: v?.tagline_en ?? '',
  description_ar: v?.description_ar ?? '', description_en: v?.description_en ?? '',
  price_amount: trimDecimal(v?.price_amount),
  duration_days: v ? String(v.duration_days) : '30',
  listing_limit: v ? String(v.listing_limit) : '',
  featured_credit: v ? String(v.featured_credit) : '0',
  social_publication_quota: v ? String(v.social_publication_quota) : '0',
  includes_verified_badge: v?.includes_verified_badge ?? false,
  includes_search_priority: v?.includes_search_priority ?? false,
  trial_available: v?.trial_available ?? false,
});

const inputOf = (f: VersionForm): PackageVersionInput => ({
  name_ar: f.name_ar.trim(),
  name_en: f.name_en.trim(),
  tagline_ar: f.tagline_ar.trim() || null,
  tagline_en: f.tagline_en.trim() || null,
  description_ar: f.description_ar.trim() || null,
  description_en: f.description_en.trim() || null,
  price_amount: f.price_amount.trim(),
  price_currency: 'USD',
  duration_days: Number(f.duration_days),
  listing_limit: Number(f.listing_limit),
  featured_credit: Number(f.featured_credit || 0),
  social_publication_quota: Number(f.social_publication_quota || 0),
  includes_verified_badge: f.includes_verified_badge,
  includes_search_priority: f.includes_search_priority,
  trial_available: f.trial_available,
});

const VERSION_FIELDS = Object.keys(formOf()).concat('price_currency');

/**
 * Create a version draft of `packageId` (§13.4), prefilled from `template` when given, or edit
 * the draft `version` (§13.5). Mount it only while open.
 */
export function VersionDialog({ packageId, version, template, onClose }: {
  packageId: string; version?: PackageVersion; template?: PackageVersion; onClose: () => void;
}) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const formId = useId();
  const [form, setForm] = useState<VersionForm>(() => formOf(version ?? template));
  const set = <K extends keyof VersionForm>(key: K, value: VersionForm[K]) => setForm((f) => ({ ...f, [key]: value }));

  const mut = useMutation({
    mutationFn: () => version ? api.commerce.updateVersion(version.id, inputOf(form)) : api.commerce.createVersion(packageId, inputOf(form)),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['packages'] });
      onClose();
    },
  });

  const label = (key: keyof VersionForm | 'price_currency') => t(`commerce.versions.fields.${key}`);
  const text = (key: 'name_ar' | 'name_en' | 'tagline_ar' | 'tagline_en', props: { required?: boolean; minLength?: number; maxLength: number; hint?: string }) => {
    const lang = key.endsWith('_ar') ? 'ar' : 'en';
    return (
      <Field label={props.required ? label(key) : `${label(key)} ${t('ui.optional')}`} hint={props.hint} error={errorFor(mut.error, key)}>
        <TextInput dir={lang === 'ar' ? 'rtl' : 'ltr'} lang={lang} required={props.required} minLength={props.minLength} maxLength={props.maxLength}
          value={form[key]} onChange={(e) => set(key, e.target.value)} />
      </Field>
    );
  };
  const count = (key: 'duration_days' | 'listing_limit' | 'featured_credit' | 'social_publication_quota', min: number, max: number, hint: string) => (
    <Field label={label(key)} hint={hint} error={errorFor(mut.error, key)}>
      <TextInput type="number" inputMode="numeric" required min={min} max={max} step={1} value={form[key]} onChange={(e) => set(key, e.target.value)} />
    </Field>
  );
  const heading = (key: 'names' | 'pricing' | 'limits' | 'features') => (
    <h3 className="pt-2 text-[12px] font-semibold uppercase tracking-wide text-ink-500">{t(`commerce.versions.sections.${key}`)}</h3>
  );

  return (
    <Dialog open onClose={onClose} size="xl" title={version ? `${t('commerce.versions.editDraft')} · ${t('commerce.versions.label', { n: version.version_number })}` : t('commerce.versions.create')} footer={
      <>
        <Button size="sm" variant="ghost" onClick={onClose}>{t('common.cancel')}</Button>
        <Button size="sm" variant="primary" type="submit" form={formId} loading={mut.isPending}>{t('common.save')}</Button>
      </>
    }>
      <form id={formId} className="space-y-4" onSubmit={(e) => { e.preventDefault(); mut.mutate(); }}>
        {!version && template && (
          <Banner tone="sky" compact icon={<Info />}>{t('commerce.versions.prefilled', { n: template.version_number })}</Banner>
        )}
        {heading('names')}
        <FormGrid>
          {text('name_ar', { required: true, minLength: 2, maxLength: 255 })}
          {text('name_en', { required: true, minLength: 2, maxLength: 255 })}
          {text('tagline_ar', { maxLength: 120, hint: t('commerce.versions.hints.tagline') })}
          {text('tagline_en', { maxLength: 120, hint: t('commerce.versions.hints.tagline') })}
          {(['description_ar', 'description_en'] as const).map((key) => (
            <Field key={key} label={`${label(key)} ${t('ui.optional')}`} error={errorFor(mut.error, key)}>
              <TextArea dir={key.endsWith('_ar') ? 'rtl' : 'ltr'} lang={key.endsWith('_ar') ? 'ar' : 'en'} maxLength={2000}
                value={form[key]} onChange={(e) => set(key, e.target.value)} />
            </Field>
          ))}
        </FormGrid>

        {heading('pricing')}
        <FormGrid>
          <Field label={label('price_amount')} hint={t('commerce.versions.hints.price')} error={errorFor(mut.error, 'price_amount')}>
            <TextInput dir="ltr" inputMode="decimal" required pattern="\d+(\.\d{1,4})?" value={form.price_amount} onChange={(e) => set('price_amount', e.target.value)} />
          </Field>
          <Field label={label('price_currency')} error={errorFor(mut.error, 'price_currency')}>
            <Select value="USD" disabled><option value="USD">USD</option></Select>
          </Field>
          {count('duration_days', 1, 3650, t('commerce.versions.hints.duration'))}
        </FormGrid>

        {heading('limits')}
        <FormGrid>
          {count('listing_limit', 0, 100000, t('commerce.versions.hints.listingLimit'))}
          {count('featured_credit', 0, 100000, t('commerce.versions.hints.credit'))}
          {count('social_publication_quota', 0, 100000, t('commerce.versions.hints.social'))}
        </FormGrid>

        {heading('features')}
        <div className="space-y-3">
          {(['includes_verified_badge', 'includes_search_priority', 'trial_available'] as const).map((key) => (
            <div key={key}>
              <Toggle checked={form[key]} onChange={(v) => set(key, v)} label={label(key)} />
              {errorFor(mut.error, key) && <p role="alert" className="mt-1 text-xs text-red-700">{errorFor(mut.error, key)}</p>}
            </div>
          ))}
        </div>
        <FormError error={mut.error} except={VERSION_FIELDS} />
      </form>
    </Dialog>
  );
}
