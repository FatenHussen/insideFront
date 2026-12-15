import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Eye, Phone } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { api } from '@/api';
import { Can } from '@/features/auth/Can';

/**
 * NFR-PRV-02 / BR-34: numbers are masked by default. Revealing one is an explicit,
 * permissioned click that writes an access-log entry on the server (SD-12).
 * The revealed value lives only in component state — never in the query cache.
 */
export function MaskedPhone({ masked, subject }: { masked: string; subject: { type: 'request' | 'listing_owner'; id: number } }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [phone, setPhone] = useState<string | null>(null);
  const reveal = useMutation({
    mutationFn: () => api.pii.revealPhone(subject),
    onSuccess: (r) => { setPhone(r.phone); void qc.invalidateQueries({ queryKey: ['audit'] }); },
  });

  if (phone) {
    return (
      <a href={`tel:${phone}`} dir="ltr" className="num inline-flex items-center gap-1.5 font-medium text-brand-700 hover:underline">
        <Phone className="size-3.5" />{phone}
      </a>
    );
  }
  return (
    <span className="inline-flex items-center gap-2">
      <span dir="ltr" className="num tracking-wide text-ink-500">{masked}</span>
      <Can permission="sensitive_data.reveal">
        <button
          type="button"
          onClick={() => reveal.mutate()}
          disabled={reveal.isPending}
          title={t('common.revealHint')}
          className="inline-flex h-6 items-center gap-1 rounded-md border border-brand-600/20 bg-brand-50 px-2 text-xs font-medium text-brand-700 transition-colors hover:border-brand-600/40 disabled:opacity-60"
        >
          <Eye className="size-3.5" />{t('common.reveal')}
        </button>
      </Can>
    </span>
  );
}
