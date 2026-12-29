import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { ImagePlus, Plus, QrCode, Trash2, Wallet } from 'lucide-react';
import { api } from '@/api';
import {
  PROMOTION_PLACEMENTS, PROMOTION_TARGETS, type PaymentMethodInfo, type PaymentSettings, type PaymentSettingsInput,
} from '@/api/modules/payments';
import { can } from '@/domain/rbac';
import { usePermissions } from '@/features/auth/sessionStore';
import { PageHeader } from '@/components/ui/PageHeader';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Field } from '@/components/ui/Dialog';
import { errorFor, FormError, Select, TextInput } from '@/components/ui/Form';
import { GUTTER, Prop, Section, SectionHeader } from '@/components/ui/Section';
import { ErrorState, Loading } from '@/components/ui/States';
import { ProtectedImage } from '@/components/domain/ProtectedImage';
import { GatedNotice, isGated } from '@/features/shared/GatedNotice';
import { fmtAmount, fmtDateTime } from '@/lib/format';
import { cn } from '@/lib/cn';
import { FinanceTabs, fieldOnly } from './shared';

const SETTINGS_KEY = ['payments', 'settings'];
/** §31.8: jpg, png or webp up to 2 MB. */
const QR_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const QR_MAX_BYTES = 2048 * 1024;
/** §31.7 limits. */
const MAX_FEATURING = 10;
const MAX_PROMOTION = 40;

/** §31.7 and §31.8: the QR code of each manual transfer method and the prices staff set. */
export function PaymentSettingsPage() {
  const { t } = useTranslation();
  const q = useQuery({ queryKey: SETTINGS_KEY, queryFn: api.payments.settings });
  if (q.isError && isGated(q.error)) return <GatedNotice phase="D2" flag="INSIDE_FEATURE_PAYMENTS" />;
  return (
    <>
      <PageHeader icon={Wallet} title={t('payments.tabs.settings')} subtitle={t('payments.settingsSubtitle')} tabs={<FinanceTabs />} />
      {q.isPending ? <Loading /> : q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : (
        <>
          <Section>
            <SectionHeader icon={<QrCode />} title={t('payments.methodsTitle')} description={t('payments.methodsHint')} />
            <div className={cn('grid gap-6 pb-6 pt-1 md:grid-cols-2', GUTTER)}>
              {q.data.methods.map((m) => <MethodCard key={m.method} method={m} />)}
              {q.data.methods.length === 0 && <p className="text-[13px] text-ink-500">{t('payments.noMethods')}</p>}
            </div>
          </Section>
          <PricesForm settings={q.data} />
          <Section>
            <SectionHeader title={t('payments.serverValues')} description={t('payments.serverValuesHint')} />
            <dl className={cn('grid gap-x-10 pb-6 sm:grid-cols-2', GUTTER)}>
              <Prop label={t('payments.gatewayCurrency')}>{q.data.gateway_currency}</Prop>
              <Prop label={t('payments.checkoutExpiry')}>{q.data.checkout_expiry_minutes}</Prop>
              {q.data.manual_proof_window_minutes !== undefined && (
                <Prop label={t('payments.proofWindow')}>{q.data.manual_proof_window_minutes}</Prop>
              )}
            </dl>
          </Section>
        </>
      )}
    </>
  );
}

function MethodCard({ method }: { method: PaymentMethodInfo }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const canManage = can(usePermissions(), 'payments.manage');
  const fileInput = useRef<HTMLInputElement>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const [removing, setRemoving] = useState(false);
  const manual = (method.collection ?? method.driver) === 'manual_transfer';

  const refresh = () => {
    void qc.invalidateQueries({ queryKey: SETTINGS_KEY });
    void qc.invalidateQueries({ queryKey: ['blob', 'payment-qr', method.method] });
  };
  const replace = useMutation({ mutationFn: (file: File) => api.payments.replaceMethodQr(method.method, file), onSuccess: refresh });
  const remove = useMutation({
    mutationFn: () => api.payments.removeMethodQr(method.method),
    onSuccess: () => { setRemoving(false); refresh(); },
  });

  const pick = (file: File) => {
    replace.reset();
    if (!QR_TYPES.includes(file.type)) { setLocalError(t('payments.qrType')); return; }
    if (file.size > QR_MAX_BYTES) { setLocalError(t('payments.qrSize')); return; }
    setLocalError(null);
    replace.mutate(file);
  };

  return (
    <div className="rounded-xl border border-line bg-surface p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-[14px] font-semibold text-ink-950">{t(`payments.methods.${method.method}`, { defaultValue: method.method })}</h3>
        <div className="flex gap-1.5">
          <Badge tone={method.enabled ? 'green' : 'neutral'}>{method.enabled ? t('payments.enabled') : t('payments.disabled')}</Badge>
          <Badge tone={method.available ? 'green' : 'amber'} dot>{method.available ? t('payments.available') : t('payments.unavailable')}</Badge>
        </div>
      </div>
      <p className="mt-1 text-xs text-ink-500">
        {t(`payments.collections.${method.collection ?? 'gateway'}`, { defaultValue: method.collection ?? '' })} · <bdi dir="ltr">{method.driver}</bdi>
      </p>

      {manual ? (
        <div className="mt-4 flex flex-col gap-4 sm:flex-row">
          <ProtectedImage queryKey={['payment-qr', method.method, method.qr_image_url ?? 'none']}
            load={method.qr_image_url ? () => api.payments.methodQr(method.method) : null}
            alt={t('payments.qrAlt', { method: t(`payments.methods.${method.method}`, { defaultValue: method.method }) })} fit="contain"
            className="size-44 shrink-0 rounded-lg border border-line bg-white" />
          <div className="min-w-0 flex-1 space-y-2 text-[13px]">
            {method.qr_image_url ? (
              <p className="text-ink-700">{t('payments.qrSet')}{method.qr_updated_at && <span className="block text-xs text-ink-500">{t('ui.updatedAt')}: {fmtDateTime(method.qr_updated_at)}</span>}</p>
            ) : (
              <p className="text-amber-700">{t('payments.qrMissing')}</p>
            )}
            {canManage && (
              <>
                <input ref={fileInput} type="file" accept={QR_TYPES.join(',')} className="hidden" aria-label={t('payments.qrUpload')}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    if (file) pick(file);
                  }} />
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" loading={replace.isPending} onClick={() => fileInput.current?.click()}>
                    <ImagePlus />{method.qr_image_url ? t('payments.qrReplace') : t('payments.qrUpload')}
                  </Button>
                  {method.qr_image_url && (
                    <Button size="sm" variant="danger" onClick={() => { remove.reset(); setRemoving(true); }}><Trash2 />{t('ui.delete')}</Button>
                  )}
                </div>
                <p className="text-xs text-ink-500">{t('payments.qrHint')}</p>
                {localError && <p role="alert" className="text-xs text-red-700">{localError}</p>}
                {errorFor(replace.error, 'image') && <p role="alert" className="text-xs text-red-700">{errorFor(replace.error, 'image')}</p>}
                <FormError error={replace.error} except={['image']} />
              </>
            )}
          </div>
        </div>
      ) : (
        <p className="mt-4 text-[13px] text-ink-500">{t('payments.gatewayMethodHint')}</p>
      )}

      <ConfirmDialog open={removing} onClose={() => setRemoving(false)} danger title={t('payments.qrRemoveTitle')}
        description={t('payments.qrRemoveHint')} confirmLabel={t('ui.delete')} loading={remove.isPending} error={remove.error}
        onConfirm={() => remove.mutate()} />
    </div>
  );
}

type FeaturingRow = { days: string; price_usd: string };
type PromotionRow = { placement: string; target_type: string; days: string; price_per_day_usd: string };

const featuringRows = (s: PaymentSettings): FeaturingRow[] => s.featuring_options.map((o) => ({ days: String(o.days), price_usd: o.price_usd }));
const promotionRows = (s: PaymentSettings): PromotionRow[] => (s.promotion_options ?? []).map((o) => ({
  placement: o.placement, target_type: o.target_type, days: String(o.days), price_per_day_usd: o.price_per_day_usd,
}));
const capacityOf = (s: PaymentSettings) => ({
  home: s.promotion_capacity?.home == null ? '' : String(s.promotion_capacity.home),
  search: s.promotion_capacity?.search == null ? '' : String(s.promotion_capacity.search),
});
const toPromotion = (rows: PromotionRow[]) => rows.map((r) => ({
  placement: r.placement, target_type: r.target_type, days: Number(r.days), price_per_day_usd: r.price_per_day_usd.trim(),
}));
const toCapacity = (c: { home: string; search: string }) => ({
  home: c.home.trim() === '' ? null : Number(c.home), search: c.search.trim() === '' ? null : Number(c.search),
});

/** PUT /payments/settings: featuring prices, and the D3 promotion daily rates and caps. */
function PricesForm({ settings }: { settings: PaymentSettings }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const canManage = can(usePermissions(), 'payments.manage');
  const [featuring, setFeaturing] = useState<FeaturingRow[]>(() => featuringRows(settings));
  const [promotion, setPromotion] = useState<PromotionRow[]>(() => promotionRows(settings));
  const [capacity, setCapacity] = useState(() => capacityOf(settings));
  const [saved, setSaved] = useState(false);
  const hasPromotion = settings.promotion_options !== undefined || settings.promotion_capacity !== undefined;

  const initial = {
    featuring: JSON.stringify(featuringRows(settings)),
    promotion: JSON.stringify(toPromotion(promotionRows(settings))),
    capacity: JSON.stringify(toCapacity(capacityOf(settings))),
  };
  const promotionDirty = JSON.stringify(toPromotion(promotion)) !== initial.promotion;
  const capacityDirty = JSON.stringify(toCapacity(capacity)) !== initial.capacity;
  const dirty = JSON.stringify(featuring) !== initial.featuring || promotionDirty || capacityDirty;

  const save = useMutation({
    mutationFn: () => {
      const input: PaymentSettingsInput = {
        featuring_options: featuring.map((r) => ({ days: Number(r.days), price_usd: r.price_usd.trim() })),
      };
      if (promotionDirty) input.promotion_options = toPromotion(promotion);
      if (capacityDirty) input.promotion_capacity = toCapacity(capacity);
      return api.payments.updateSettings(input);
    },
    onSuccess: (next) => {
      qc.setQueryData(SETTINGS_KEY, next);
      setFeaturing(featuringRows(next));
      setPromotion(promotionRows(next));
      setCapacity(capacityOf(next));
      setSaved(true);
    },
  });
  useEffect(() => { if (dirty) setSaved(false); }, [dirty]);

  const edit = () => { save.reset(); };
  const setF = (i: number, patch: Partial<FeaturingRow>) => { edit(); setFeaturing((rows) => rows.map((r, j) => (j === i ? { ...r, ...patch } : r))); };
  const setP = (i: number, patch: Partial<PromotionRow>) => { edit(); setPromotion((rows) => rows.map((r, j) => (j === i ? { ...r, ...patch } : r))); };
  const err = (field: string) => errorFor(save.error, field);

  return (
    <form onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
      <Section>
        <SectionHeader title={t('payments.featuring')} description={t('payments.featuringHint')} />
        <div className={cn('max-w-2xl space-y-3 pb-6 pt-1', GUTTER)}>
          {featuring.length === 0 && <p className="text-[13px] text-amber-700">{t('payments.featuringEmpty')}</p>}
          {featuring.map((row, i) => (
            <div key={i} className="grid grid-cols-[1fr_1fr_auto] items-start gap-3">
              <Field label={t('payments.days')} error={err(`featuring_options.${i}.days`)}>
                <TextInput type="number" min={1} max={365} step={1} required disabled={!canManage} value={row.days} onChange={(e) => setF(i, { days: e.target.value })} />
              </Field>
              <Field label={t('payments.priceUsd')} error={err(`featuring_options.${i}.price_usd`)}>
                <TextInput type="number" min={0.01} max={100000} step={0.01} required disabled={!canManage} dir="ltr" value={row.price_usd}
                  onChange={(e) => setF(i, { price_usd: e.target.value })} />
              </Field>
              {canManage && (
                <Button size="icon" variant="ghost" className="mt-6" aria-label={t('ui.remove')} title={t('ui.remove')}
                  onClick={() => { edit(); setFeaturing((rows) => rows.filter((_, j) => j !== i)); }}><Trash2 /></Button>
              )}
            </div>
          ))}
          {fieldOnly(save.error, 'featuring_options') && <p role="alert" className="text-xs text-red-700">{fieldOnly(save.error, 'featuring_options')}</p>}
          {canManage && featuring.length < MAX_FEATURING && (
            <Button size="sm" onClick={() => { edit(); setFeaturing((rows) => [...rows, { days: '', price_usd: '' }]); }}><Plus />{t('payments.addOption')}</Button>
          )}
        </div>
      </Section>

      {hasPromotion && (
        <Section>
          <SectionHeader title={t('payments.promotion')} description={t('payments.promotionHint')} />
          <div className={cn('space-y-3 pb-6 pt-1', GUTTER)}>
            {promotion.length === 0 && <p className="text-[13px] text-ink-500">{t('payments.promotionEmpty')}</p>}
            {promotion.map((row, i) => {
              const total = Number(row.days) > 0 && Number(row.price_per_day_usd) > 0 ? Number(row.days) * Number(row.price_per_day_usd) : null;
              return (
                <div key={i} className="grid grid-cols-2 items-start gap-3 md:grid-cols-[1fr_1fr_0.7fr_1fr_0.8fr_auto]">
                  <Field label={t('payments.placement')} error={err(`promotion_options.${i}.placement`)}>
                    <Select disabled={!canManage} value={row.placement} onChange={(e) => setP(i, { placement: e.target.value })}>
                      {PROMOTION_PLACEMENTS.map((v) => <option key={v} value={v}>{t(`payments.placements.${v}`)}</option>)}
                    </Select>
                  </Field>
                  <Field label={t('payments.target')} error={err(`promotion_options.${i}.target_type`)}>
                    <Select disabled={!canManage} value={row.target_type} onChange={(e) => setP(i, { target_type: e.target.value })}>
                      {PROMOTION_TARGETS.map((v) => <option key={v} value={v}>{t(`payments.targets.${v}`)}</option>)}
                    </Select>
                  </Field>
                  <Field label={t('payments.days')} error={err(`promotion_options.${i}.days`)}>
                    <TextInput type="number" min={1} max={365} step={1} required disabled={!canManage} value={row.days} onChange={(e) => setP(i, { days: e.target.value })} />
                  </Field>
                  <Field label={t('payments.pricePerDay')} error={err(`promotion_options.${i}.price_per_day_usd`)}>
                    <TextInput type="number" min={0.01} max={10000} step={0.01} required disabled={!canManage} dir="ltr" value={row.price_per_day_usd}
                      onChange={(e) => setP(i, { price_per_day_usd: e.target.value })} />
                  </Field>
                  <Field label={t('payments.total')}>
                    <span className="num block py-2 text-[13.5px] text-ink-700">{total === null ? '—' : fmtAmount(total.toFixed(2), 'USD')}</span>
                  </Field>
                  {canManage && (
                    <Button size="icon" variant="ghost" className="mt-6" aria-label={t('ui.remove')} title={t('ui.remove')}
                      onClick={() => { edit(); setPromotion((rows) => rows.filter((_, j) => j !== i)); }}><Trash2 /></Button>
                  )}
                </div>
              );
            })}
            {fieldOnly(save.error, 'promotion_options') && <p role="alert" className="text-xs text-red-700">{fieldOnly(save.error, 'promotion_options')}</p>}
            {canManage && promotion.length < MAX_PROMOTION && (
              <Button size="sm" onClick={() => { edit(); setPromotion((rows) => [...rows, { placement: 'home', target_type: 'organization', days: '', price_per_day_usd: '' }]); }}>
                <Plus />{t('payments.addOption')}
              </Button>
            )}

            <div className="grid max-w-2xl gap-3 pt-4 sm:grid-cols-2">
              {PROMOTION_PLACEMENTS.map((placement) => (
                <Field key={placement} label={t('payments.capacity', { placement: t(`payments.placements.${placement}`) })}
                  hint={t('payments.capacityHint')} error={err(`promotion_capacity.${placement}`)}>
                  <TextInput type="number" min={1} max={1000} step={1} disabled={!canManage} value={capacity[placement]}
                    placeholder={t('payments.unlimited')} onChange={(e) => { edit(); setCapacity((c) => ({ ...c, [placement]: e.target.value })); }} />
                </Field>
              ))}
            </div>
          </div>
        </Section>
      )}

      {canManage && (
        <div className={cn('flex flex-wrap items-center gap-3 border-b border-line py-4', GUTTER)}>
          <Button type="submit" variant="primary" loading={save.isPending} disabled={!dirty}>{t('ui.saveChanges')}</Button>
          {saved && !dirty && <span role="status" className="text-xs text-ink-500">{t('ui.saved')}</span>}
          <FormError error={save.error} except={['featuring_options', 'promotion_options', 'promotion_capacity']} />
        </div>
      )}
    </form>
  );
}
