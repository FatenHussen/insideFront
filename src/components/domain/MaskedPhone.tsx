import { useEffect, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Eye, Phone } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ApiError } from '@/api/errors';
import { Can } from '@/features/auth/Can';
import { Dialog, Field, inputClass } from '@/components/ui/Dialog';
import { Button } from '@/components/ui/Button';

/**
 * NFR-PRV-02 / BR-34: numbers are masked by default. Revealing one is an explicit,
 * permissioned action with a stated purpose, which the server writes to the
 * sensitive-access log (SD-12). The revealed value lives only in component state —
 * never in the query cache.
 */
export function MaskedPhone({ masked, onReveal }: { masked: string | null; onReveal: (purpose: string) => Promise<{ phone: string }> }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [phone, setPhone] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const [purpose, setPurpose] = useState('');
  useEffect(() => { if (asking) setPurpose(''); }, [asking]);

  const reveal = useMutation({
    mutationFn: () => onReveal(purpose.trim()),
    onSuccess: (r) => {
      setPhone(r.phone);
      setAsking(false);
      void qc.invalidateQueries({ queryKey: ['audit'] });
    },
  });
  const err = reveal.error instanceof ApiError ? reveal.error : null;

  if (phone) {
    return (
      <a href={`tel:${phone}`} dir="ltr" className="num inline-flex items-center gap-1.5 font-medium text-brand-700 hover:underline">
        <Phone className="size-3.5" />{phone}
      </a>
    );
  }
  return (
    <span className="inline-flex items-center gap-2">
      <span dir="ltr" className="num tracking-wide text-ink-500">{masked ?? '—'}</span>
      <Can permission="sensitive_data.reveal">
        <button
          type="button"
          onClick={() => { reveal.reset(); setAsking(true); }}
          title={t('common.revealHint')}
          className="inline-flex h-6 items-center gap-1 rounded-md border border-brand-600/20 bg-brand-50 px-2 text-xs font-medium text-brand-700 transition-colors hover:border-brand-600/40 disabled:opacity-60"
        >
          <Eye className="size-3.5" />{t('common.reveal')}
        </button>
        <Dialog open={asking} onClose={() => setAsking(false)} title={t('common.revealTitle')} description={t('common.revealHint')} footer={
          <>
            <Button size="sm" variant="ghost" onClick={() => setAsking(false)}>{t('common.cancel')}</Button>
            <Button size="sm" variant="primary" loading={reveal.isPending} disabled={purpose.trim().length < 3} onClick={() => reveal.mutate()}>
              <Eye />{t('common.reveal')}
            </Button>
          </>
        }>
          <Field label={t('common.revealPurpose')} hint={t('common.revealPurposeHint')} error={err?.field('purpose') ?? (err && !err.field('purpose') ? err.message : undefined)}>
            <textarea className={`${inputClass} min-h-20 resize-y`} autoFocus maxLength={300} value={purpose} onChange={(e) => setPurpose(e.target.value)} />
          </Field>
        </Dialog>
      </Can>
    </span>
  );
}
