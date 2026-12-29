import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, ArrowRight, Check, FileImage, X } from 'lucide-react';
import { api } from '@/api';
import type { AccountTransaction, GatewayEvent, StaffPayment } from '@/api/modules/payments';
import { can } from '@/domain/rbac';
import { usePermissions } from '@/features/auth/sessionStore';
import { useStaffDirectory } from '@/features/lookups';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { Dialog, Field } from '@/components/ui/Dialog';
import { DataTable } from '@/components/ui/DataTable';
import { errorFor, FormError, TextArea, TextInput } from '@/components/ui/Form';
import { Banner, GUTTER, Prop, Section, SectionHeader } from '@/components/ui/Section';
import { ErrorState, Loading } from '@/components/ui/States';
import { ProtectedImage } from '@/components/domain/ProtectedImage';
import { PersonName } from '@/components/domain/PersonName';
import { ReasonDialog } from '@/components/domain/ReasonDialog';
import { GatedNotice, isGated } from '@/features/shared/GatedNotice';
import { fmtAmount, fmtBytes, fmtDateTime } from '@/lib/format';
import { cn } from '@/lib/cn';
import { PaymentStatusBadge, ReconciliationBadge, REVIEW_STATUS } from './shared';

const MANUAL = 'manual_transfer';
/** `decimal:0,2` and `gt:0` of the approve route. */
const AMOUNT = /^\d+(\.\d{1,2})?$/;

/** UC-49 step 3 and §31.9: one payment, its transfer receipt, and the staff decision on it. */
export function PaymentDetail({ id }: { id: string }) {
  const { t, i18n } = useTranslation();
  const qc = useQueryClient();
  const permissions = usePermissions();
  const staff = useStaffDirectory();
  const canDecide = can(permissions, 'payments.reconcile');
  const [approving, setApproving] = useState(false);
  const [rejecting, setRejecting] = useState(false);

  const q = useQuery({ queryKey: ['payments', 'detail', id], queryFn: () => api.payments.get(id) });
  const refresh = () => { void qc.invalidateQueries({ queryKey: ['payments'] }); };
  const reconcile = useMutation({ mutationFn: () => api.payments.reconcile(id), onSuccess: refresh });
  const fulfil = useMutation({ mutationFn: () => api.payments.fulfil(id), onSuccess: refresh });
  const reject = useMutation({
    mutationFn: (reason: string) => api.payments.reject(id, reason),
    onSuccess: () => { setRejecting(false); refresh(); },
  });

  if (q.isPending) return <Loading />;
  if (q.isError && isGated(q.error)) return <GatedNotice phase="D2" flag="INSIDE_FEATURE_PAYMENTS" />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;

  const { payment: p, gateway_events: events, account_transactions: transactions } = q.data;
  const matches = q.data.proof_matches ?? [];
  const manual = p.collection === MANUAL;
  const label = (group: string, value: string) => t(`payments.${group}.${value}`, { defaultValue: value });
  const text = (v: { ar: string; en: string }) => (i18n.language === 'en' ? v.en || v.ar : v.ar || v.en);
  const actionError = reconcile.error ?? fulfil.error;

  return (
    <>
      <PageHeader title={p.reference} subtitle={text(p.description)} meta={<PaymentStatusBadge status={p.status} />}
        actions={
          <>
            <Link to={p.status === REVIEW_STATUS ? '/finance/review' : '/finance'}
              className="inline-flex h-8 items-center gap-1.5 rounded-[10px] px-3 text-[13px] font-medium text-ink-700 hover:bg-ink-100">
              <ArrowRight className="size-3.5 ltr:rotate-180" aria-hidden />{t('common.back')}
            </Link>
            {canDecide && manual && p.status !== 'succeeded' && (
              <Button size="sm" variant="primary" onClick={() => setApproving(true)}><Check />{t('payments.approve')}</Button>
            )}
            {canDecide && manual && p.status === REVIEW_STATUS && (
              <Button size="sm" variant="danger" onClick={() => { reject.reset(); setRejecting(true); }}><X />{t('payments.reject')}</Button>
            )}
            {canDecide && !manual && (
              <Button size="sm" loading={reconcile.isPending} onClick={() => reconcile.mutate()}>{t('payments.reconcile')}</Button>
            )}
            {canDecide && p.status === 'succeeded' && !p.fulfilled_at && (
              <Button size="sm" loading={fulfil.isPending} onClick={() => fulfil.mutate()}>{t('payments.fulfil')}</Button>
            )}
          </>
        } />

      {actionError && <Banner tone="red" icon={<AlertTriangle />} compact>{actionError instanceof Error ? actionError.message : String(actionError)}</Banner>}
      {matches.length > 0 && (
        <Banner tone="amber" icon={<AlertTriangle />}>
          <p className="font-medium">{t('payments.proofMatches', { n: matches.length })}</p>
          <p className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs">
            {matches.map((m) => (
              <Link key={m.id} to={`/finance/payments/${m.id}`} className="num underline">{m.reference} · {label('status', m.status)}</Link>
            ))}
          </p>
        </Banner>
      )}
      {p.reconciliation_status === 'mismatch' && <Banner tone="red" icon={<AlertTriangle />} compact>{t('payments.mismatchHint')}</Banner>}
      {p.fulfillment_error && <Banner tone="red" icon={<AlertTriangle />} compact>{t('payments.fulfilError')}: {p.fulfillment_error}</Banner>}

      <div className={cn('grid gap-x-10 lg:grid-cols-2', GUTTER)}>
        <div className="py-5">
          <h2 className="pb-2 text-[13.5px] font-semibold text-ink-950">{t('payments.sections.purchase')}</h2>
          <dl>
            <Prop label={t('payments.cols.purpose')}>{label('purpose', p.purpose)}</Prop>
            <Prop label={t('payments.item')}>{text(p.description)}</Prop>
            <Prop label={t('payments.cols.payer')}>
              {p.payer ? <PersonName name={p.payer.display_name} role="customer" phoneMasked={p.payer.phone_masked} /> : t('payments.deletedPayer')}
            </Prop>
            {p.payer?.phone_masked && <Prop label={t('payments.phone')}><bdi dir="ltr" className="num">{p.payer.phone_masked}</bdi></Prop>}
            <Prop label={t('payments.office')}>{p.organization ? <bdi>{p.organization.commercial_name}</bdi> : t('payments.noOffice')}</Prop>
            {p.fulfillment?.summary && <Prop label={t('payments.fulfilment')}><Summary value={p.fulfillment.summary} /></Prop>}
          </dl>

          <h2 className="pb-2 pt-6 text-[13.5px] font-semibold text-ink-950">{t('payments.sections.amount')}</h2>
          <dl>
            <Prop label={t('payments.price')}>{fmtAmount(p.price.price, p.price.currency)}</Prop>
            {Number(p.price.discount) > 0 && <Prop label={t('payments.discount')}>{fmtAmount(p.price.discount, p.price.currency)}</Prop>}
            <Prop label={t('payments.cols.amount')}><strong className="num">{fmtAmount(p.price.amount, p.price.currency)}</strong></Prop>
            {p.gateway_amount && (
              <Prop label={t('payments.toCollect')}>
                <strong className="num">{fmtAmount(p.gateway_amount.amount, p.gateway_amount.currency)}</strong>
                <span className="num ms-2 text-xs text-ink-500">{t('payments.rate', { rate: p.gateway_amount.rate })}</span>
              </Prop>
            )}
            {p.gateway_amount_received && (
              <Prop label={t('payments.received')}>{fmtAmount(p.gateway_amount_received, p.gateway_amount?.currency ?? 'SYP')}</Prop>
            )}
            <Prop label={t('payments.method')}>{label('methods', p.method)}{p.collection && <span className="text-ink-500"> · {label('collections', p.collection)}</span>}</Prop>
            {p.gateway_reference && <Prop label={t('payments.gatewayReference')}><bdi className="num">{p.gateway_reference}</bdi></Prop>}
          </dl>

          <h2 className="pb-2 pt-6 text-[13.5px] font-semibold text-ink-950">{t('payments.sections.state')}</h2>
          <dl>
            <Prop label={t('ui.status')}><PaymentStatusBadge status={p.status} /></Prop>
            <Prop label={t('payments.reconciliation')}><ReconciliationBadge status={p.reconciliation_status} /></Prop>
            <Prop label={t('ui.createdAt')}>{fmtDateTime(p.created_at)}</Prop>
            {p.expires_at && p.status === 'pending' && <Prop label={t('payments.expiresAt')}>{fmtDateTime(p.expires_at)}</Prop>}
            {p.paid_at && <Prop label={t('payments.paidAt')}>{fmtDateTime(p.paid_at)}</Prop>}
            {p.failed_at && <Prop label={t('payments.failedAt')}>{fmtDateTime(p.failed_at)}</Prop>}
            {p.failure_reason && <Prop label={t('payments.failureReason')}>{label('failure', p.failure_reason)}</Prop>}
            {p.review && (
              <>
                <Prop label={t('payments.decision')}>{label('decisions', p.review.decision)}</Prop>
                <Prop label={t('payments.reviewedBy')}>
                  {staff.name(p.review.reviewed_by) ?? '—'}{p.review.reviewed_at && <span className="text-ink-500"> · {fmtDateTime(p.review.reviewed_at)}</span>}
                </Prop>
                {p.review.note && <Prop label={t('payments.reviewNote')}>{p.review.note}</Prop>}
              </>
            )}
          </dl>

          {p.receipt && (
            <>
              <h2 className="pb-2 pt-6 text-[13.5px] font-semibold text-ink-950">{t('payments.sections.receipt')}</h2>
              <dl>
                <Prop label={t('payments.receiptNumber')}><bdi className="num">{p.receipt.number}</bdi></Prop>
                <Prop label={t('payments.issuedAt')}>{fmtDateTime(p.receipt.issued_at)}</Prop>
                <Prop label={t('payments.collected')}>{fmtAmount(p.receipt.amount_collected.amount, p.receipt.amount_collected.currency)}</Prop>
              </dl>
            </>
          )}
        </div>

        <div className="py-5">
          <h2 className="pb-2 text-[13.5px] font-semibold text-ink-950">{t('payments.sections.proof')}</h2>
          {p.proof ? (
            <div className="space-y-3">
              <ProtectedImage queryKey={['payment-proof', p.id, p.proof.submitted_at]} load={() => api.payments.proof(p.id)}
                alt={t('payments.proofAlt', { reference: p.reference })} fit="contain"
                className="h-[420px] w-full rounded-xl border border-line" />
              <dl>
                <Prop label={t('payments.proofAt')}>{fmtDateTime(p.proof.submitted_at)}</Prop>
                {p.proof.size_bytes ? <Prop label={t('payments.proofSize')}>{fmtBytes(p.proof.size_bytes)}</Prop> : null}
                {p.proof.note && <Prop label={t('payments.payerNote')}>{p.proof.note}</Prop>}
              </dl>
            </div>
          ) : (
            <div className="grid min-h-40 place-items-center rounded-xl border border-dashed border-line-strong text-center text-[13px] text-ink-500">
              <div className="space-y-2 px-6">
                <FileImage className="mx-auto size-5 text-ink-400" aria-hidden />
                <p>{manual ? t('payments.noProof') : t('payments.gatewayNoProof')}</p>
              </div>
            </div>
          )}
        </div>
      </div>

      <Section className="border-t">
        <SectionHeader title={t('payments.sections.events')} />
        <DataTable<GatewayEvent> hideToolbar query={staticQuery(events)} rowKey={(r) => r.id} empty={t('payments.noEvents')}
          columns={[
            { key: 'source', header: t('payments.cols.source'), cell: (r) => label('sources', r.source) },
            { key: 'reported', header: t('payments.cols.reported'), cell: (r) => (r.reported_amount ? fmtAmount(r.reported_amount, r.reported_currency ?? 'SYP') : '—') },
            { key: 'outcome', header: t('payments.cols.outcome'), cell: (r) => r.outcome },
            { key: 'at', header: t('payments.cols.receivedAt'), cell: (r) => fmtDateTime(r.received_at) },
          ]} />
      </Section>
      <Section>
        <SectionHeader title={t('payments.tabs.transactions')} />
        <DataTable<AccountTransaction> hideToolbar query={staticQuery(transactions)} rowKey={(r) => r.id} empty={t('payments.noTransactions')}
          columns={[
            { key: 'type', header: t('payments.cols.type'), cell: (r) => r.type },
            { key: 'usd', header: t('payments.cols.amount'), cell: (r) => fmtAmount(r.amount_usd, 'USD') },
            { key: 'col', header: t('payments.collected'), cell: (r) => fmtAmount(r.amount_collected.amount, r.amount_collected.currency) },
            { key: 'at', header: t('ui.createdAt'), cell: (r) => fmtDateTime(r.occurred_at) },
          ]} />
      </Section>

      <ApproveDialog payment={p} open={approving} onClose={() => setApproving(false)} onDone={() => { setApproving(false); refresh(); }} />
      <ReasonDialog open={rejecting} onClose={() => setRejecting(false)} title={t('payments.rejectTitle', { reference: p.reference })}
        hint={t('payments.rejectHint')} confirmLabel={t('payments.reject')} danger minLength={3}
        loading={reject.isPending} error={reject.error} onConfirm={({ reason }) => reject.mutate(reason)} />
    </>
  );
}

/** A fixed list in the shape DataTable expects from a query. */
function staticQuery<T>(rows: T[]) {
  return { isPending: false, isError: false, error: null, data: rows, refetch: () => undefined };
}

/** Fulfilment summary (`kind`, `status`, `starts_at`, `ends_at`, …) as short label/value pairs. */
function Summary({ value }: { value: Record<string, unknown> }) {
  const parts: ReactNode[] = [];
  for (const [k, v] of Object.entries(value)) {
    if (v === null || v === undefined || typeof v === 'object') continue;
    const s = String(v);
    parts.push(<span key={k} className="block text-xs"><span className="text-ink-500">{k}: </span>{/^\d{4}-\d{2}-\d{2}T/.test(s) ? fmtDateTime(s) : s}</span>);
  }
  return <>{parts}</>;
}

/** §31.9 approve: confirm after the money reached the administration's account. */
function ApproveDialog({ payment, open, onClose, onDone }: { payment: StaffPayment; open: boolean; onClose: () => void; onDone: () => void }) {
  const { t } = useTranslation();
  const [amount, setAmount] = useState('');
  const [reference, setReference] = useState('');
  const [note, setNote] = useState('');
  const approve = useMutation({
    mutationFn: () => api.payments.approve(payment.id, {
      amount_received: amount.trim() || null,
      transaction_reference: reference.trim() || null,
      note: note.trim() || null,
    }),
    onSuccess: onDone,
  });
  useEffect(() => {
    if (open) { setAmount(''); setReference(''); setNote(''); approve.reset(); }
  }, [open]);

  const trimmed = amount.trim();
  const amountValid = trimmed === '' || (AMOUNT.test(trimmed) && Number(trimmed) > 0);
  const expected = payment.gateway_amount ? fmtAmount(payment.gateway_amount.amount, payment.gateway_amount.currency) : '—';
  const differs = trimmed !== '' && amountValid && payment.gateway_amount && Number(trimmed) !== Number(payment.gateway_amount.amount);

  return (
    <Dialog open={open} onClose={onClose} title={t('payments.approveTitle', { reference: payment.reference })} footer={
      <>
        <Button size="sm" variant="ghost" onClick={onClose}>{t('common.cancel')}</Button>
        <Button size="sm" variant="primary" loading={approve.isPending} disabled={!amountValid} onClick={() => approve.mutate()}>
          <Check />{t('payments.approve')}
        </Button>
      </>
    }>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (amountValid) approve.mutate(); }}>
        <p className="text-[13.5px] leading-relaxed text-ink-700">{t('payments.approveHint', { amount: expected })}</p>
        <Field label={`${t('payments.amountReceived')} ${t('ui.optional')}`} hint={t('payments.amountReceivedHint', { amount: expected })}
          error={errorFor(approve.error, 'amount_received') ?? (amountValid ? undefined : t('payments.amountInvalid'))}>
          <TextInput inputMode="decimal" dir="ltr" value={amount} placeholder={payment.gateway_amount?.amount ?? ''} onChange={(e) => setAmount(e.target.value)} />
        </Field>
        {differs && <p className="text-xs text-amber-700">{t('payments.amountDiffers')}</p>}
        <Field label={`${t('payments.transactionReference')} ${t('ui.optional')}`} hint={t('payments.transactionReferenceHint')}
          error={errorFor(approve.error, 'transaction_reference')}>
          <TextInput dir="ltr" maxLength={120} value={reference} onChange={(e) => setReference(e.target.value)} />
        </Field>
        <Field label={t('common.note')} error={errorFor(approve.error, 'note')}>
          <TextArea maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
        <FormError error={approve.error} except={['amount_received', 'transaction_reference', 'note']} />
      </form>
    </Dialog>
  );
}
