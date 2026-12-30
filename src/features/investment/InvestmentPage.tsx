import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { TrendingUp } from 'lucide-react';
import { api } from '@/api';
import { can } from '@/domain/rbac';
import { usePermissions } from '@/features/auth/sessionStore';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Field } from '@/components/ui/Dialog';
import { errorFor, FormError, TextArea } from '@/components/ui/Form';
import { Badge } from '@/components/ui/Badge';
import { ErrorState, Loading } from '@/components/ui/States';
import { GUTTER, Section, SectionHeader } from '@/components/ui/Section';
import { GatedNotice, isGated } from '@/features/shared/GatedNotice';
import { fmtDateTime } from '@/lib/format';
import { cn } from '@/lib/cn';
import { InvestmentTabs } from './investmentUi';
import { ProjectDetail, ProjectsList } from './Projects';
import { OpportunitiesList, OpportunityDetail } from './Opportunities';
import { ReviewQueue, ReviewTaskPage } from './Reviews';
import { InterestsPage } from './Interests';

/**
 * Investment (D3): `/investment` projects, `/investment/projects/:id`, `/investment/opportunities[/:id]`,
 * `/investment/reviews[/:taskId]`, `/investment/interests`, `/investment/disclaimers`.
 */
export function InvestmentPage() {
  const splat = useParams()['*'] ?? '';
  const [tab, id] = splat.split('/');
  if (tab === 'projects' && id) return <ProjectDetail id={id} />;
  if (tab === 'opportunities') return id ? <OpportunityDetail id={id} /> : <OpportunitiesList />;
  if (tab === 'reviews') return id ? <ReviewTaskPage key={id} id={id} /> : <ReviewQueue />;
  if (tab === 'interests') return <InterestsPage />;
  if (tab === 'disclaimers') return <Disclaimers />;
  return <ProjectsList />;
}

/** §30.25–30.26: immutable disclaimer versions; publishing makes a new current one. */
function Disclaimers() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const permissions = usePermissions();
  const q = useQuery({ queryKey: ['investments', 'disclaimers'], queryFn: api.investments.disclaimers });
  const [ar, setAr] = useState('');
  const [en, setEn] = useState('');
  const [confirming, setConfirming] = useState(false);
  const save = useMutation({
    mutationFn: () => api.investments.publishDisclaimer(ar.trim(), en.trim()),
    onSuccess: () => { setConfirming(false); setAr(''); setEn(''); void qc.invalidateQueries({ queryKey: ['investments'] }); },
  });
  if (q.isError && isGated(q.error)) return <GatedNotice phase="D3" flag="INSIDE_FEATURE_INVESTMENTS" />;
  const valid = ar.trim().length >= 10 && en.trim().length >= 10;
  return (
    <>
      <PageHeader icon={TrendingUp} title={t('investments.tabs.disclaimers')} subtitle={t('investments.disclaimerImmutable')} tabs={<InvestmentTabs />} />
      {q.isPending ? <Loading /> : q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : (
        <Section>
          <SectionHeader title={t('investments.versions')} />
          {q.data.items.length === 0 ? <p className={cn('pb-5 text-[13px] text-amber-700', GUTTER)}>{t('investments.disclaimerNone')}</p> : (
            <ul className={cn('divide-y divide-line border-t border-line', GUTTER)}>
              {q.data.items.map((item) => (
                <li key={item.id} className="space-y-1.5 py-3 text-[13px]">
                  <div className="flex items-center gap-2 font-medium">
                    {t('investments.disclaimerVersion', { n: item.version_number })} · {fmtDateTime(item.published_at)}
                    {item.id === q.data.current_version_id && <Badge tone="green">{t('investments.disclaimerCurrent')}</Badge>}
                  </div>
                  <p className="whitespace-pre-line text-ink-700" dir="rtl" lang="ar">{item.body.ar}</p>
                  <p className="whitespace-pre-line text-ink-500" dir="ltr" lang="en">{item.body.en}</p>
                </li>
              ))}
            </ul>
          )}
        </Section>
      )}
      {can(permissions, 'investment_disclaimer.manage') && (
        <form className={cn('max-w-2xl space-y-3 py-6', GUTTER)} onSubmit={(e) => { e.preventDefault(); if (valid) { save.reset(); setConfirming(true); } }}>
          <h2 className="text-[14.5px] font-semibold text-ink-950">{t('investments.publishDisclaimer')}</h2>
          <Field label={t('investments.bodyAr')} hint={t('investments.bodyLength')} error={errorFor(save.error, 'body_ar')}>
            <TextArea dir="rtl" lang="ar" minLength={10} maxLength={5000} value={ar} onChange={(e) => setAr(e.target.value)} />
          </Field>
          <Field label={t('investments.bodyEn')} hint={t('investments.bodyLength')} error={errorFor(save.error, 'body_en')}>
            <TextArea dir="ltr" lang="en" minLength={10} maxLength={5000} value={en} onChange={(e) => setEn(e.target.value)} />
          </Field>
          <FormError error={save.error} except={['body_ar', 'body_en']} />
          <Button type="submit" variant="primary" disabled={!valid}>{t('ui.publish')}</Button>
        </form>
      )}
      <ConfirmDialog open={confirming} onClose={() => setConfirming(false)} title={t('investments.publishDisclaimer')}
        description={t('investments.disclaimerImmutable')} confirmLabel={t('ui.publish')}
        loading={save.isPending} error={save.error} onConfirm={() => save.mutate()} />
    </>
  );
}
