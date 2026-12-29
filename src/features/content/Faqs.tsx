import { useId, useState } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { CircleHelp, Plus } from 'lucide-react';
import { api } from '@/api';
import type { Faq, FaqInput } from '@/api/modules/content';
import { can } from '@/domain/rbac';
import { usePermissions } from '@/features/auth/sessionStore';
import { PageHeader } from '@/components/ui/PageHeader';
import { FilterBar, FilterSelect, SearchInput } from '@/components/ui/Filters';
import { DataTable } from '@/components/ui/DataTable';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Dialog, Field } from '@/components/ui/Dialog';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { errorFor, FormError, FormGrid, TextArea, TextInput, Toggle } from '@/components/ui/Form';
import { fmtDateTime } from '@/lib/format';
import { ContentTabs, LANGS, langLabel, langProps, ToggleError } from './kit';

const QUERY_KEY = ['faqs'];
const FIELDS = ['question_ar', 'question_en', 'answer_ar', 'answer_en', 'display_order', 'is_active'];

/** «الأسئلة الشائعة» of the app's help screen (§25.9): active and hidden questions together. */
export function Faqs() {
  const { t } = useTranslation();
  const canManage = can(usePermissions(), 'content.manage');
  const [search, setSearch] = useState('');
  const [visibility, setVisibility] = useState<'' | 'active' | 'hidden'>('');
  const [editing, setEditing] = useState<Faq | 'new' | null>(null);
  const q = useQuery({
    queryKey: [...QUERY_KEY, { search, visibility }],
    queryFn: () => api.content.faqs({ q: search || undefined, is_active: visibility ? visibility === 'active' : undefined }),
    placeholderData: keepPreviousData,
  });

  return (
    <>
      <PageHeader icon={CircleHelp} title={t('content.tabs.faqs')} subtitle={t('content.faqs.subtitle')} tabs={<ContentTabs />}
        actions={canManage ? <Button size="sm" variant="primary" onClick={() => setEditing('new')}><Plus />{t('content.faqs.create')}</Button> : undefined} />
      <FilterBar>
        <SearchInput value={search} onChange={setSearch} />
        <FilterSelect label={t('ui.status')} value={visibility} onChange={setVisibility}
          options={(['active', 'hidden'] as const).map((v) => ({ value: v, label: t(`content.faqs.visibility.${v}`) }))} />
      </FilterBar>
      <DataTable query={q} rowKey={(r) => r.id} onRowClick={setEditing} empty={search || visibility ? t('ui.noResults') : t('content.faqs.empty')}
        columns={[
          { key: 'order', header: t('content.cols.order'), className: 'w-20', cell: (r) => <span className="num">{r.display_order}</span> },
          {
            key: 'question', header: t('content.cols.question'), cell: (r) => (
              <div className="max-w-2xl">
                <p className="line-clamp-1 font-medium text-ink-950">{r.question_ar}</p>
                <p className="line-clamp-1 text-xs text-ink-500">{r.answer_ar}</p>
              </div>
            ),
          },
          {
            key: 'en', header: t('content.screens.lang.en'), className: 'hidden lg:table-cell',
            cell: (r) => (r.question_en && r.answer_en ? t('ui.yes') : <span className="text-ink-400">{t('ui.no')}</span>),
          },
          {
            key: 'status', header: t('ui.status'),
            cell: (r) => <Badge dot tone={r.is_active ? 'green' : 'neutral'}>{t(`content.faqs.visibility.${r.is_active ? 'active' : 'hidden'}`)}</Badge>,
          },
          { key: 'updated', header: t('ui.updatedAt'), className: 'hidden md:table-cell', cell: (r) => (r.updated_at ? fmtDateTime(r.updated_at) : '—') },
        ]} />
      {editing && (
        <FaqEditor key={editing === 'new' ? 'new' : editing.id} faq={editing === 'new' ? null : editing} canManage={canManage}
          onClose={() => setEditing(null)} />
      )}
    </>
  );
}

interface FaqDraft { question_ar: string; question_en: string; answer_ar: string; answer_en: string; display_order: string; is_active: boolean }

const draftOf = (faq: Faq | null): FaqDraft => ({
  question_ar: faq?.question_ar ?? '', question_en: faq?.question_en ?? '', answer_ar: faq?.answer_ar ?? '', answer_en: faq?.answer_en ?? '',
  display_order: String(faq?.display_order ?? 0), is_active: faq?.is_active ?? true,
});

/** Create or edit one question; delete goes through a confirmation. Read-only without content.manage. */
function FaqEditor({ faq, canManage, onClose }: { faq: Faq | null; canManage: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const formId = useId();
  const [draft, setDraft] = useState(() => draftOf(faq));
  const [confirmDelete, setConfirmDelete] = useState(false);
  const refresh = () => { void qc.invalidateQueries({ queryKey: QUERY_KEY }); };

  const save = useMutation({
    mutationFn: () => {
      const body: FaqInput = {
        question_ar: draft.question_ar.trim(),
        question_en: draft.question_en.trim() || null,
        answer_ar: draft.answer_ar.trim(),
        answer_en: draft.answer_en.trim() || null,
        display_order: Number(draft.display_order || 0),
        is_active: draft.is_active,
      };
      return faq ? api.content.updateFaq(faq.id, body) : api.content.createFaq(body);
    },
    onSuccess: () => { refresh(); onClose(); },
  });
  const remove = useMutation({
    mutationFn: () => api.content.deleteFaq(faq!.id),
    onSuccess: () => { refresh(); setConfirmDelete(false); onClose(); },
  });
  const setField = <K extends keyof FaqDraft>(key: K, value: FaqDraft[K]) => { save.reset(); setDraft((d) => ({ ...d, [key]: value })); };

  return (
    <>
      <Dialog open onClose={onClose} size="lg" title={faq ? (canManage ? t('content.faqs.edit') : t('content.cols.question')) : t('content.faqs.create')} footer={
        <>
          {faq && canManage && <Button size="sm" variant="danger" className="me-auto" onClick={() => setConfirmDelete(true)}>{t('ui.delete')}</Button>}
          <Button size="sm" variant="ghost" onClick={onClose}>{canManage ? t('common.cancel') : t('common.close')}</Button>
          {canManage && (
            <Button size="sm" variant="primary" type="submit" form={formId} loading={save.isPending}>{faq ? t('ui.saveChanges') : t('ui.create')}</Button>
          )}
        </>
      }>
        <form id={formId} className="space-y-4" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
          <fieldset disabled={!canManage} className="space-y-4">
            <FormGrid>
              {LANGS.map((l) => (
                <Field key={l} label={langLabel(t, t('content.faqs.fields.question'), l)} error={errorFor(save.error, `question_${l}`)}>
                  <TextInput {...langProps(l)} required={l === 'ar'} minLength={l === 'ar' ? 3 : undefined} maxLength={300}
                    value={draft[`question_${l}` as const]} onChange={(e) => setField(`question_${l}` as const, e.target.value)} />
                </Field>
              ))}
            </FormGrid>
            <FormGrid>
              {LANGS.map((l) => (
                <Field key={l} label={langLabel(t, t('content.faqs.fields.answer'), l)} error={errorFor(save.error, `answer_${l}`)}>
                  <TextArea {...langProps(l)} rows={6} required={l === 'ar'} minLength={l === 'ar' ? 3 : undefined} maxLength={5000}
                    value={draft[`answer_${l}` as const]} onChange={(e) => setField(`answer_${l}` as const, e.target.value)} />
                </Field>
              ))}
            </FormGrid>
            <FormGrid>
              <Field label={t('content.faqs.fields.order')} hint={t('content.faqs.orderHint')} error={errorFor(save.error, 'display_order')}>
                <TextInput type="number" inputMode="numeric" min={0} max={10000} step={1} className="num"
                  value={draft.display_order} onChange={(e) => setField('display_order', e.target.value)} />
              </Field>
              <div className="pt-6">
                <Toggle checked={draft.is_active} onChange={(v) => setField('is_active', v)} disabled={!canManage}
                  label={t('content.faqs.fields.active')} hint={t('content.faqs.fields.activeHint')} />
                <ToggleError error={save.error} field="is_active" />
              </div>
            </FormGrid>
          </fieldset>
          <FormError error={save.error} except={FIELDS} />
        </form>
      </Dialog>
      {faq && (
        <ConfirmDialog open={confirmDelete} onClose={() => setConfirmDelete(false)} danger title={t('content.faqs.deleteTitle')}
          description={<><p className="font-medium text-ink-950">{faq.question_ar}</p><p className="mt-2">{t('content.faqs.deleteHint')}</p></>}
          confirmLabel={t('ui.delete')} loading={remove.isPending} error={remove.error} onConfirm={() => remove.mutate()} />
      )}
    </>
  );
}
