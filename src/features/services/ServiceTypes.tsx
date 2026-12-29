import { useState, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Pencil, Plus, Sparkles, Trash2 } from 'lucide-react';
import { api } from '@/api';
import type { ServiceType, ServiceTypeInput } from '@/api/modules/services';
import { can } from '@/domain/rbac';
import { usePermissions } from '@/features/auth/sessionStore';
import { PageHeader } from '@/components/ui/PageHeader';
import { DataTable } from '@/components/ui/DataTable';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Dialog, Field } from '@/components/ui/Dialog';
import { FormError, FormGrid, TextArea, TextInput, Toggle, errorFor } from '@/components/ui/Form';

const TYPES_KEY = ['services', 'types'];

/** "25.0000" USD → "$25"; up to the four decimals the API stores. */
function priceLabel(amount: string, currency: string, lang: string): string {
  const value = Number(amount);
  try {
    return new Intl.NumberFormat(lang === 'en' ? 'en-US' : 'ar-SY-u-nu-latn', {
      style: 'currency', currency, minimumFractionDigits: 0, maximumFractionDigits: 4,
    }).format(value);
  } catch {
    return `${value} ${currency}`;
  }
}

/** Service types catalog (§24.8–24.11): list, create, edit, delete. */
export function ServiceTypes({ tabs }: { tabs: ReactNode }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const qc = useQueryClient();
  const canManage = can(usePermissions(), 'service_catalog.manage');
  const q = useQuery({ queryKey: TYPES_KEY, queryFn: api.services.types });
  const [editing, setEditing] = useState<ServiceType | 'new' | null>(null);
  const [deleting, setDeleting] = useState<ServiceType | null>(null);

  const refresh = () => { void qc.invalidateQueries({ queryKey: TYPES_KEY }); };
  const remove = useMutation({
    mutationFn: (id: string) => api.services.deleteType(id),
    onSuccess: () => { setDeleting(null); refresh(); },
  });
  const nameOf = (st: ServiceType) => (lang === 'en' ? st.name_en || st.name_ar : st.name_ar || st.name_en);
  const descriptionOf = (st: ServiceType) => (lang === 'en' ? st.description_en ?? st.description_ar : st.description_ar ?? st.description_en);
  const nextOrder = (q.data ?? []).reduce((n, st) => Math.max(n, st.display_order), 0) + 1;

  return (
    <>
      <PageHeader icon={Sparkles} title={t('services.tabs.catalog')} subtitle={t('services.types.subtitle')} tabs={tabs}
        actions={canManage ? <Button size="sm" variant="primary" onClick={() => setEditing('new')}><Plus />{t('services.types.add')}</Button> : undefined} />
      <DataTable query={q} rowKey={(r) => r.id} empty={t('ui.noResults')} emptyIcon={<Sparkles />}
        columns={[
          { key: 'order', header: t('services.cols.order'), className: 'w-16', cell: (r) => <span className="num">{r.display_order}</span> },
          {
            key: 'name', header: t('services.cols.type'), cell: (r) => (
              <div className="min-w-0 max-w-md">
                <p className="font-medium text-ink-950">{nameOf(r)}</p>
                {descriptionOf(r) && <p className="line-clamp-1 text-xs text-ink-500">{descriptionOf(r)}</p>}
              </div>
            ),
          },
          { key: 'code', header: t('services.cols.code'), className: 'hidden md:table-cell', cell: (r) => <bdi dir="ltr" className="num text-ink-700">{r.code}</bdi> },
          {
            key: 'price', header: t('services.cols.price'), cell: (r) => (r.price
              ? <bdi dir="ltr" className="num">{priceLabel(r.price.amount, r.price.currency, lang)}</bdi>
              : <span className="text-ink-500">{t('services.types.onContact')}</span>),
          },
          { key: 'active', header: t('ui.status'), cell: (r) => <Badge tone={r.is_active ? 'green' : 'neutral'}>{r.is_active ? t('ui.active') : t('ui.inactive')}</Badge> },
          ...(canManage ? [{
            key: 'actions', header: <span className="sr-only">{t('ui.actions')}</span>, className: 'text-end',
            cell: (r: ServiceType) => (
              <div className="flex justify-end gap-1">
                <Button size="sm" variant="ghost" onClick={() => setEditing(r)}><Pencil />{t('ui.edit')}</Button>
                <Button size="sm" variant="ghost" className="text-red-700" onClick={() => setDeleting(r)}><Trash2 />{t('ui.delete')}</Button>
              </div>
            ),
          }] : []),
        ]} />
      {editing && (
        <ServiceTypeDialog type={editing === 'new' ? null : editing} nextOrder={nextOrder}
          onClose={() => setEditing(null)} onSaved={refresh} />
      )}
      <ConfirmDialog open={!!deleting} onClose={() => { setDeleting(null); remove.reset(); }} danger
        title={deleting ? t('services.types.deleteTitle', { name: nameOf(deleting) }) : ''}
        description={t('services.types.deleteHint')} confirmLabel={t('ui.delete')}
        loading={remove.isPending} error={remove.error} onConfirm={() => deleting && remove.mutate(deleting.id)} />
    </>
  );
}

interface Draft {
  code: string;
  name_ar: string;
  name_en: string;
  description_ar: string;
  description_en: string;
  price_amount: string;
  price_currency: string;
  is_active: boolean;
  display_order: string;
}

const FIELDS = ['code', 'name_ar', 'name_en', 'description_ar', 'description_en', 'price_amount', 'price_currency', 'is_active', 'display_order'];

/**
 * POST / PATCH /admin/service-types. An empty price sends amount and currency as null, so the
 * app shows "set on contact". The code is fixed after creation.
 */
function ServiceTypeDialog({ type, nextOrder, onClose, onSaved }: {
  type: ServiceType | null; nextOrder: number; onClose: () => void; onSaved: () => void;
}) {
  const { t, i18n } = useTranslation();
  const isNew = type === null;
  const [draft, setDraft] = useState<Draft>(() => ({
    code: type?.code ?? '',
    name_ar: type?.name_ar ?? '',
    name_en: type?.name_en ?? '',
    description_ar: type?.description_ar ?? '',
    description_en: type?.description_en ?? '',
    price_amount: type?.price ? String(Number(type.price.amount)) : '',
    price_currency: type?.price?.currency ?? 'USD',
    is_active: type?.is_active ?? true,
    display_order: String(type?.display_order ?? nextOrder),
  }));

  const input = (): ServiceTypeInput => {
    const amount = draft.price_amount.trim();
    return {
      name_ar: draft.name_ar.trim(),
      name_en: draft.name_en.trim(),
      description_ar: draft.description_ar.trim() || null,
      description_en: draft.description_en.trim() || null,
      price_amount: amount || null,
      price_currency: amount ? draft.price_currency : null,
      is_active: draft.is_active,
      ...(draft.display_order.trim() === '' ? {} : { display_order: Number(draft.display_order) }),
    };
  };
  const save = useMutation({
    mutationFn: () => (isNew
      ? api.services.createType({ ...input(), code: draft.code.trim(), name_ar: draft.name_ar.trim(), name_en: draft.name_en.trim() })
      : api.services.updateType(type.id, input())),
    onSuccess: () => { onSaved(); onClose(); },
  });

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => { save.reset(); setDraft((d) => ({ ...d, [key]: value })); };
  const bind = (key: Exclude<keyof Draft, 'is_active'>) => ({
    value: draft[key],
    onChange: (e: { target: { value: string } }) => set(key, e.target.value),
  });
  const err = (key: string) => errorFor(save.error, key);
  const hasPrice = draft.price_amount.trim() !== '';

  return (
    <Dialog open onClose={onClose} size="lg"
      title={isNew ? t('services.types.createTitle') : t('services.types.editTitle', { name: i18n.language === 'en' ? type.name_en : type.name_ar })}
      footer={
        <>
          <Button size="sm" variant="ghost" onClick={onClose}>{t('common.cancel')}</Button>
          <Button size="sm" variant="primary" type="submit" form="service-type-form" loading={save.isPending}>
            {isNew ? t('ui.create') : t('ui.saveChanges')}
          </Button>
        </>
      }>
      <form id="service-type-form" className="space-y-4" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
        <Field label={t('services.types.code')} hint={isNew ? t('services.types.codeHint') : t('services.types.codeLocked')} error={err('code')}>
          <TextInput dir="ltr" required disabled={!isNew} minLength={2} maxLength={60} pattern="[a-z][a-z0-9_]*" autoComplete="off" {...bind('code')} />
        </Field>
        <FormGrid>
          <Field label={t('services.types.nameAr')} error={err('name_ar')}>
            <TextInput dir="rtl" lang="ar" required minLength={2} maxLength={160} {...bind('name_ar')} />
          </Field>
          <Field label={t('services.types.nameEn')} error={err('name_en')}>
            <TextInput dir="ltr" lang="en" required minLength={2} maxLength={160} {...bind('name_en')} />
          </Field>
          <Field label={`${t('services.types.descriptionAr')} ${t('ui.optional')}`} error={err('description_ar')}>
            <TextArea dir="rtl" lang="ar" maxLength={2000} {...bind('description_ar')} />
          </Field>
          <Field label={`${t('services.types.descriptionEn')} ${t('ui.optional')}`} error={err('description_en')}>
            <TextArea dir="ltr" lang="en" maxLength={2000} {...bind('description_en')} />
          </Field>
        </FormGrid>
        <div className="grid gap-4 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <Field label={`${t('services.types.priceAmount')} ${t('ui.optional')}`} hint={t('services.types.priceHint')} error={err('price_amount')}>
            <TextInput dir="ltr" inputMode="decimal" pattern="\d+(\.\d{1,4})?" autoComplete="off"
              placeholder={t('services.types.onContact')} {...bind('price_amount')} />
          </Field>
          <Field label={t('services.types.priceCurrency')} hint={t('services.types.currencyHint')} error={err('price_currency')}>
            <TextInput dir="ltr" required={hasPrice} disabled={!hasPrice} minLength={3} maxLength={3} pattern="[A-Z]{3}" autoComplete="off"
              value={draft.price_currency} onChange={(e) => set('price_currency', e.target.value.toUpperCase().replace(/[^A-Z]/g, ''))} />
          </Field>
        </div>
        <Field label={t('services.types.order')} hint={t('services.types.orderHint')} error={err('display_order')}>
          <TextInput type="number" dir="ltr" step={1} min={0} max={100000} className="sm:w-40" {...bind('display_order')} />
        </Field>
        <Toggle checked={draft.is_active} onChange={(v) => set('is_active', v)} label={t('services.types.active')} hint={t('services.types.activeHint')} />
        <FormError error={save.error} except={FIELDS} />
      </form>
    </Dialog>
  );
}
