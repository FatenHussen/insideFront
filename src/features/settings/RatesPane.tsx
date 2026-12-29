import { useState } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Plus, TrendingUp } from 'lucide-react';
import { api } from '@/api';
import { ApiError } from '@/api/errors';
import type { CurrentExchangeRate, ExchangeRate, ExchangeRateInput } from '@/api/modules/settings';
import { can } from '@/domain/rbac';
import { usePermissions } from '@/features/auth/sessionStore';
import { useStaffDirectory } from '@/features/lookups';
import { DataTable } from '@/components/ui/DataTable';
import { Badge, type Tone } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Dialog, Field } from '@/components/ui/Dialog';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { FormError, FormGrid, TextArea, TextInput, errorFor } from '@/components/ui/Form';
import { GUTTER, Section, SectionHeader } from '@/components/ui/Section';
import { fmtDateTime } from '@/lib/format';
import { cn } from '@/lib/cn';
import { SettingsHeader } from './SettingsHeader';

type RateState = 'inForce' | 'scheduled' | 'superseded';
const STATE_TONE: Record<RateState, Tone> = { inForce: 'green', scheduled: 'sky', superseded: 'neutral' };

/** Milliseconds of an API timestamp; Laravel may send six fractional digits. */
const toTime = (iso: string) => Date.parse(iso.replace(/(\.\d{3})\d+/, '$1'));
const pairOf = (r: { base_currency: string; quote_currency: string }) => `${r.base_currency}/${r.quote_currency}`;

function fmtRate(rate: string, lang: string) {
  return new Intl.NumberFormat(lang === 'en' ? 'en-US' : 'ar-SY-u-nu-latn', { maximumFractionDigits: 10 }).format(Number(rate));
}

/**
 * The state of each listed rate. The rates in force come from the public endpoint; while it is
 * unavailable, the newest reached rate of each pair on this page stands in for it.
 */
function rateState(row: ExchangeRate, rows: ExchangeRate[], current: CurrentExchangeRate[] | undefined): RateState {
  const at = toTime(row.effective_at);
  if (at > Date.now()) return 'scheduled';
  const inForce = current
    ? current.some((c) => pairOf(c) === pairOf(row) && toTime(c.effective_at) === at)
    : !rows.some((r) => r.id !== row.id && pairOf(r) === pairOf(row) && toTime(r.effective_at) <= Date.now() && toTime(r.effective_at) > at);
  return inForce ? 'inForce' : 'superseded';
}

/** Exchange rates (§18.3–18.4): append-only history, the rates in force, and adding a rate. */
export function RatesPane() {
  const { t, i18n } = useTranslation();
  const qc = useQueryClient();
  const canManage = can(usePermissions(), 'exchange_rates.manage');
  const staff = useStaffDirectory();
  const [page, setPage] = useState(1);
  const [adding, setAdding] = useState(false);
  const q = useQuery({
    queryKey: ['exchange-rates', page],
    queryFn: () => api.settings.exchangeRates({ page }),
    placeholderData: keepPreviousData,
  });
  const current = useQuery({ queryKey: ['exchange-rates', 'current'], queryFn: api.settings.currentExchangeRates });
  const rows = q.data?.data ?? [];

  return (
    <>
      <SettingsHeader title={t('settings.tabs.rates')}
        actions={canManage ? <Button size="sm" variant="primary" onClick={() => setAdding(true)}><Plus />{t('settings.rates.add')}</Button> : undefined} />
      {current.data && (
        <Section>
          <SectionHeader icon={<TrendingUp />} title={t('settings.rates.current')} />
          <div className={cn('flex flex-wrap gap-x-10 gap-y-3 pb-5', GUTTER)}>
            {current.data.length === 0 && <p className="text-[13px] text-ink-500">{t('settings.rates.noCurrent')}</p>}
            {current.data.map((c) => (
              <div key={pairOf(c)} className="min-w-0">
                <p className="text-xs text-ink-500"><bdi dir="ltr">{c.base_currency} → {c.quote_currency}</bdi></p>
                <p className="num text-[20px] font-semibold leading-tight text-ink-950"><bdi dir="ltr">{fmtRate(c.rate, i18n.language)}</bdi></p>
                <p className="num text-xs text-ink-500">{t('settings.rates.since', { date: fmtDateTime(c.effective_at) })}</p>
              </div>
            ))}
          </div>
        </Section>
      )}
      <DataTable query={q} rowKey={(r) => r.id} onPage={setPage} empty={t('ui.noResults')}
        columns={[
          { key: 'pair', header: t('settings.cols.pair'), cell: (r) => <bdi dir="ltr" className="font-medium">{pairOf(r)}</bdi> },
          { key: 'rate', header: t('settings.cols.rate'), cell: (r) => <bdi dir="ltr" className="num">{fmtRate(r.rate, i18n.language)}</bdi> },
          { key: 'at', header: t('settings.cols.effective'), cell: (r) => <span className="num whitespace-nowrap">{fmtDateTime(r.effective_at)}</span> },
          {
            key: 'state', header: t('settings.cols.state'), cell: (r) => {
              const state = rateState(r, rows, current.data);
              return <Badge tone={STATE_TONE[state]} dot={state === 'inForce'}>{t(`settings.rates.state.${state}`)}</Badge>;
            },
          },
          { key: 'reason', header: t('common.reason'), cell: (r) => <span className="line-clamp-2 max-w-md">{r.reason}</span> },
          { key: 'by', header: t('settings.cols.createdBy'), className: 'hidden lg:table-cell', cell: (r) => staff.name(r.created_by) ?? '—' },
        ]} />
      {adding && <AddRateDialog onClose={() => setAdding(false)} onSaved={() => { void qc.invalidateQueries({ queryKey: ['exchange-rates'] }); }} />}
    </>
  );
}

/** "Now" for a datetime-local input, in the device's time zone. */
function localNow(): string {
  const d = new Date();
  d.setSeconds(0, 0);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

/** POST /settings/exchange-rates. Rates are append-only, so the form ends in a confirmation. */
function AddRateDialog({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const { t, i18n } = useTranslation();
  const [base, setBase] = useState('USD');
  const [quote, setQuote] = useState('SYP');
  const [rate, setRate] = useState('');
  const [effectiveAt, setEffectiveAt] = useState(localNow);
  const [reason, setReason] = useState('');
  const [confirming, setConfirming] = useState(false);

  const samePair = base.length === 3 && base === quote;
  const input = (): ExchangeRateInput => ({
    base_currency: base,
    quote_currency: quote,
    // The API wants 1–10 decimal places, so a whole number goes as "13000.0".
    rate: rate.includes('.') ? rate : `${rate}.0`,
    effective_at: new Date(effectiveAt).toISOString(),
    reason: reason.trim(),
  });
  const save = useMutation({
    mutationFn: () => api.settings.createExchangeRate(input()),
    onSuccess: () => { onSaved(); onClose(); },
    // A field error belongs next to its field, in the form under the confirmation.
    onError: (error) => { if (error instanceof ApiError && error.status === 422) setConfirming(false); },
  });
  const edit = (set: (v: string) => void) => (e: { target: { value: string } }) => { save.reset(); set(e.target.value); };
  const currency = (set: (v: string) => void) => edit((v) => set(v.toUpperCase().replace(/[^A-Z]/g, '')));
  const fields = ['base_currency', 'quote_currency', 'rate', 'effective_at', 'reason'];

  return (
    <>
      <Dialog open onClose={onClose} title={t('settings.rates.addTitle')} description={t('settings.rates.addHint')} footer={
        <>
          <Button size="sm" variant="ghost" onClick={onClose}>{t('common.cancel')}</Button>
          <Button size="sm" variant="primary" type="submit" form="add-rate-form" disabled={samePair}>{t('settings.rates.add')}</Button>
        </>
      }>
        <form id="add-rate-form" className="space-y-4" onSubmit={(e) => { e.preventDefault(); setConfirming(true); }}>
          <FormGrid>
            <Field label={t('settings.rates.base')} hint={t('settings.rates.currencyHint')} error={errorFor(save.error, 'base_currency')}>
              <TextInput dir="ltr" required minLength={3} maxLength={3} pattern="[A-Z]{3}" autoComplete="off" value={base} onChange={currency(setBase)} />
            </Field>
            <Field label={t('settings.rates.quote')} hint={t('settings.rates.currencyHint')}
              error={samePair ? t('settings.rates.samePair') : errorFor(save.error, 'quote_currency')}>
              <TextInput dir="ltr" required minLength={3} maxLength={3} pattern="[A-Z]{3}" autoComplete="off" value={quote} onChange={currency(setQuote)} />
            </Field>
          </FormGrid>
          <Field label={t('settings.rates.rate')} hint={t('settings.rates.rateHint', { base: base || '—', quote: quote || '—' })} error={errorFor(save.error, 'rate')}>
            <TextInput dir="ltr" required inputMode="decimal" pattern="\d+(\.\d{1,10})?" autoComplete="off" value={rate} onChange={edit(setRate)} />
          </Field>
          <Field label={t('settings.rates.effectiveAt')} hint={t('settings.rates.effectiveHint')} error={errorFor(save.error, 'effective_at')}>
            <TextInput type="datetime-local" required value={effectiveAt} onChange={edit(setEffectiveAt)} />
          </Field>
          <Field label={t('settings.rates.reason')} error={errorFor(save.error, 'reason')}>
            <TextArea required minLength={3} maxLength={1000} value={reason} onChange={edit(setReason)} />
          </Field>
          <FormError error={confirming ? null : save.error} except={fields} />
        </form>
      </Dialog>
      <ConfirmDialog open={confirming} onClose={() => setConfirming(false)} title={t('settings.rates.confirmTitle')}
        description={confirming && t('settings.rates.confirmBody', {
          base, quote, rate: fmtRate(rate, i18n.language), date: fmtDateTime(new Date(effectiveAt).toISOString()),
        })}
        confirmLabel={t('settings.rates.add')} loading={save.isPending} error={save.error} onConfirm={() => save.mutate()} />
    </>
  );
}
