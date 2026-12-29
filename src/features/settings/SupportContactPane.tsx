import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { ExternalLink, LifeBuoy } from 'lucide-react';
import { api } from '@/api';
import {
  SUPPORT_CONTACT_FIELDS, type SupportContact, type SupportContactField, type SupportContactFields,
} from '@/api/modules/settings';
import { can } from '@/domain/rbac';
import { usePermissions } from '@/features/auth/sessionStore';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Dialog';
import { FormError, TextInput, errorFor } from '@/components/ui/Form';
import { GUTTER, Section, SectionHeader } from '@/components/ui/Section';
import { ErrorState, Loading } from '@/components/ui/States';
import { fmtDateTime } from '@/lib/format';
import { cn } from '@/lib/cn';
import { SettingsHeader } from './SettingsHeader';

const QUERY_KEY = ['settings', 'support-contact'];

/** Same rule as the API: digits with an optional leading +, spaces, brackets and dashes (6–40). */
const PHONE_PATTERN = '\\+?[0-9 \\(\\)\\-]{6,40}';

const INPUT: Record<SupportContactField, { type: string; maxLength: number; dir: 'ltr' | 'rtl'; pattern?: string; autoComplete: string }> = {
  phone: { type: 'tel', maxLength: 40, dir: 'ltr', pattern: PHONE_PATTERN, autoComplete: 'off' },
  whatsapp: { type: 'tel', maxLength: 40, dir: 'ltr', pattern: PHONE_PATTERN, autoComplete: 'off' },
  email: { type: 'email', maxLength: 160, dir: 'ltr', autoComplete: 'off' },
  hours_ar: { type: 'text', maxLength: 120, dir: 'rtl', autoComplete: 'off' },
  hours_en: { type: 'text', maxLength: 120, dir: 'ltr', autoComplete: 'off' },
};

/** «المساعدة والدعم» channels (§18.5): what the team saved, next to what the app actually shows. */
export function SupportContactPane() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const canManage = can(usePermissions(), 'settings.manage');
  const q = useQuery({ queryKey: QUERY_KEY, queryFn: api.settings.supportContact });
  const [draft, setDraft] = useState<Partial<Record<SupportContactField, string>>>({});

  const stored = q.data?.stored;
  const value = (f: SupportContactField) => draft[f] ?? stored?.[f] ?? '';
  /** Only the fields that differ from what is stored; a blank field becomes null (fall back to configuration). */
  const changes = (): Partial<SupportContactFields> => {
    const out: Partial<SupportContactFields> = {};
    for (const f of SUPPORT_CONTACT_FIELDS) {
      const next = value(f).trim() || null;
      if (next !== (stored?.[f] ?? null)) out[f] = next;
    }
    return out;
  };
  const dirty = Object.keys(changes()).length > 0;

  const save = useMutation({
    mutationFn: () => api.settings.updateSupportContact(changes()),
    onSuccess: (next) => {
      qc.setQueryData<SupportContact>(QUERY_KEY, next);
      setDraft({});
    },
  });

  return (
    <>
      <SettingsHeader title={t('settings.tabs.support')} subtitle={t('settings.support.subtitle')} />
      {q.isPending ? <Loading /> : q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : (
        <Section>
          <SectionHeader icon={<LifeBuoy />} title={t('settings.tabs.support')} description={t('settings.support.blankHint')}
            aside={(
              <span className="num shrink-0 text-xs text-ink-500">
                {t('ui.updatedAt')}: {q.data.updated_at ? fmtDateTime(q.data.updated_at) : t('settings.support.neverSaved')}
              </span>
            )} />
          <form className={cn('max-w-4xl pb-8 pt-2', GUTTER)} onSubmit={(e) => { e.preventDefault(); if (dirty) save.mutate(); }}>
            <div className="hidden gap-6 pb-2 text-xs font-medium text-ink-500 sm:grid sm:grid-cols-2">
              <span>{t('settings.support.stored')}</span>
              <span>{t('settings.support.effective')}</span>
            </div>
            <div className="divide-y divide-line border-y border-line">
              {SUPPORT_CONTACT_FIELDS.map((f) => (
                <div key={f} className="grid gap-3 py-4 sm:grid-cols-2 sm:gap-6">
                  <Field label={t(`settings.support.fields.${f}`)} error={errorFor(save.error, f)}
                    hint={f === 'phone' || f === 'whatsapp' ? t('settings.support.phoneHint') : undefined}>
                    <TextInput {...INPUT[f]} lang={f === 'hours_ar' ? 'ar' : f === 'hours_en' ? 'en' : undefined}
                      value={value(f)} disabled={!canManage}
                      onChange={(e) => { save.reset(); setDraft((d) => ({ ...d, [f]: e.target.value })); }} />
                  </Field>
                  <EffectiveValue field={f} contact={q.data} />
                </div>
              ))}
            </div>
            <FormError error={save.error} except={SUPPORT_CONTACT_FIELDS} className="pt-3" />
            {canManage && (
              <div className="flex items-center gap-3 pt-4">
                <Button type="submit" variant="primary" loading={save.isPending} disabled={!dirty}>{t('ui.saveChanges')}</Button>
                {save.isSuccess && <span role="status" className="text-xs text-ink-500">{t('ui.saved')}</span>}
              </div>
            )}
          </form>
        </Section>
      )}
    </>
  );
}

/** The value the app receives for one channel, and where it comes from. */
function EffectiveValue({ field, contact }: { field: SupportContactField; contact: SupportContact }) {
  const { t } = useTranslation();
  const shown = contact.effective[field];
  const source = contact.stored[field] !== null ? 'panel' : shown !== null ? 'config' : 'hidden';
  return (
    <div className="space-y-1.5">
      {/* Visible on narrow screens; on wide ones it only keeps the box level with the input. */}
      <span className="block text-[13px] font-medium text-ink-800 sm:invisible">{t('settings.support.effective')}</span>
      <div className="flex min-h-[38px] flex-wrap items-center gap-2 rounded-[10px] bg-paper px-3 py-2">
        {shown !== null
          ? <bdi dir={INPUT[field].dir} className="min-w-0 break-words text-[13.5px] text-ink-950">{shown}</bdi>
          : <span className="text-[13.5px] text-ink-500">—</span>}
        <Badge tone={source === 'panel' ? 'brand' : source === 'config' ? 'sky' : 'neutral'} className="ms-auto">
          {t(source === 'panel' ? 'settings.support.fromPanel' : source === 'config' ? 'settings.support.fromConfig' : 'settings.support.hidden')}
        </Badge>
      </div>
      {field === 'whatsapp' && contact.effective.whatsapp_url && (
        <a href={contact.effective.whatsapp_url} target="_blank" rel="noreferrer noopener"
          className="inline-flex items-center gap-1 text-xs text-brand-700 hover:underline">
          <ExternalLink className="size-3" aria-hidden />{t('settings.support.openWhatsapp')}
        </a>
      )}
    </div>
  );
}
