import { useId, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { FileText, Pencil, Plus } from 'lucide-react';
import { api } from '@/api';
import type { DocumentRequirement, RequirementType, RequirementUpdate } from '@/api/modules/offices';
import { can } from '@/domain/rbac';
import { usePermissions } from '@/features/auth/sessionStore';
import { FilterBar } from '@/components/ui/Filters';
import { Segmented } from '@/components/ui/Tabs';
import { DataTable } from '@/components/ui/DataTable';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Dialog, Field } from '@/components/ui/Dialog';
import { errorFor, FormError, FormGrid, TextInput, Toggle } from '@/components/ui/Form';
import { Empty } from '@/components/ui/States';
import { GatedNotice, isGated } from '@/features/shared/GatedNotice';

/**
 * The documents the app asks for: an office's verification documents (§11.9, any staff with
 * organizations.review or organizations.manage) and the developer / investment-company
 * capability documents (§28.5–28.7, D3 gate, organizations.capabilities.review or
 * organizations.manage). Only organizations.manage edits. There is no delete: deactivate.
 */
export function RequirementsTab() {
  const { t, i18n } = useTranslation();
  const permissions = usePermissions();
  const canManage = can(permissions, 'organizations.manage');
  const kinds: RequirementType[] = [
    ...(canManage || can(permissions, 'organizations.review') ? ['office' as const] : []),
    ...(canManage || can(permissions, 'organizations.capabilities.review') ? ['property_developer' as const, 'investment_company' as const] : []),
  ];
  const [kind, setKind] = useState<RequirementType>(kinds[0] ?? 'office');
  const [editing, setEditing] = useState<DocumentRequirement | 'new' | null>(null);
  const q = useQuery({
    queryKey: ['document-requirements', kind],
    queryFn: () => (kind === 'office' ? api.offices.officeRequirements() : api.offices.requirements(kind)),
    enabled: kinds.includes(kind),
  });

  if (kinds.length === 0) return <Empty message={t('common.forbidden')} className="flex-1" />;
  const gated = kind !== 'office' && q.isError && isGated(q.error);
  const name = (r: DocumentRequirement) => (i18n.language === 'en' ? r.name.en || r.name.ar : r.name.ar || r.name.en);

  return (
    <>
      <FilterBar>
        {kinds.length > 1 && (
          <Segmented value={kind} onChange={(k) => { setKind(k); setEditing(null); }} label={t('organizations.requirements.type')}
            options={kinds.map((k) => ({ value: k, label: t(`organizations.requirements.types.${k}`) }))} />
        )}
        <p className="text-xs text-ink-500">{kind === 'office' ? t('organizations.requirements.hintOffice') : t('organizations.requirements.hintCapability')}</p>
      </FilterBar>
      {gated ? <GatedNotice phase="D3" flag="INSIDE_FEATURE_INVESTMENTS" /> : (
        <DataTable query={q} rowKey={(r) => r.id} empty={t('ui.noResults')} emptyIcon={<FileText />}
          toolbarEnd={canManage && <Button size="sm" variant="primary" onClick={() => setEditing('new')}><Plus />{t('organizations.requirements.create')}</Button>}
          columns={[
            { key: 'order', header: t('commerce.cols.order'), cell: (r) => <span className="num">{r.display_order}</span>, className: 'w-20' },
            { key: 'code', header: t('organizations.requirements.code'), cell: (r) => <bdi dir="ltr" className="font-mono text-[12.5px]">{r.code}</bdi> },
            { key: 'name', header: t('organizations.requirements.name'), cell: (r) => name(r) },
            {
              key: 'req', header: t('organizations.requirements.isRequired'), cell: (r) => (
                <Badge tone={r.is_required ? 'brand' : 'neutral'}>{r.is_required ? t('organizations.requirements.mandatory') : t('organizations.requirements.optional')}</Badge>
              ),
            },
            {
              key: 'active', header: t('ui.status'), cell: (r) => (
                <Badge tone={r.is_active ? 'green' : 'neutral'} dot>{r.is_active ? t('organizations.requirements.shown') : t('organizations.requirements.hidden')}</Badge>
              ),
            },
            ...(canManage ? [{
              key: 'act', header: t('ui.actions'), className: 'w-28',
              cell: (r: DocumentRequirement) => <Button size="sm" onClick={() => setEditing(r)}><Pencil />{t('ui.edit')}</Button>,
            }] : []),
          ]} />
      )}
      {editing && <RequirementDialog kind={kind} requirement={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} />}
    </>
  );
}

/** Create (§11.9 / §28.6) or edit (§11.9 / §28.7) one requirement of `kind`. Mount it only while open. */
function RequirementDialog({ kind, requirement, onClose }: { kind: RequirementType; requirement?: DocumentRequirement; onClose: () => void }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const formId = useId();
  const [code, setCode] = useState('');
  const [nameAr, setNameAr] = useState(requirement?.name.ar ?? '');
  const [nameEn, setNameEn] = useState(requirement?.name.en ?? '');
  const [isRequired, setIsRequired] = useState(requirement?.is_required ?? true);
  const [isActive, setIsActive] = useState(requirement?.is_active ?? true);
  const [order, setOrder] = useState(requirement ? String(requirement.display_order) : '');

  const mut = useMutation({
    mutationFn: () => {
      const fields = {
        name_ar: nameAr.trim(),
        name_en: nameEn.trim(),
        is_required: isRequired,
        ...(order.trim() !== '' ? { display_order: Number(order) } : {}),
      };
      if (requirement) {
        const update: RequirementUpdate = { ...fields, is_active: isActive };
        return kind === 'office' ? api.offices.updateOfficeRequirement(requirement.id, update) : api.offices.updateRequirement(requirement.id, update);
      }
      const input = { code: code.trim(), ...fields };
      return kind === 'office' ? api.offices.createOfficeRequirement(input) : api.offices.createRequirement({ ...input, organization_type: kind });
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['document-requirements'] });
      onClose();
    },
  });
  const fieldNames = ['code', 'organization_type', 'name_ar', 'name_en', 'is_required', 'is_active', 'display_order'];

  return (
    <Dialog open onClose={onClose}
      title={requirement ? t('organizations.requirements.edit') : t('organizations.requirements.create')}
      description={t(`organizations.requirements.types.${kind}`)} footer={
        <>
          <Button size="sm" variant="ghost" onClick={onClose}>{t('common.cancel')}</Button>
          <Button size="sm" variant="primary" type="submit" form={formId} loading={mut.isPending}>{t('common.save')}</Button>
        </>
      }>
      <form id={formId} className="space-y-4" onSubmit={(e) => { e.preventDefault(); mut.mutate(); }}>
        {requirement ? (
          <p className="text-[13px] text-ink-500">{t('organizations.requirements.code')}: <bdi dir="ltr" className="font-mono text-ink-900">{requirement.code}</bdi></p>
        ) : (
          <Field label={t('organizations.requirements.code')} hint={t('organizations.requirements.codeHint')} error={errorFor(mut.error, 'code', 'organization_type')}>
            <TextInput dir="ltr" autoFocus required maxLength={80} pattern="[a-z0-9_\-]+" value={code} onChange={(e) => setCode(e.target.value.toLowerCase())} />
          </Field>
        )}
        <FormGrid>
          <Field label={t('organizations.requirements.nameAr')} error={errorFor(mut.error, 'name_ar')}>
            <TextInput dir="rtl" lang="ar" required maxLength={160} value={nameAr} onChange={(e) => setNameAr(e.target.value)} />
          </Field>
          <Field label={t('organizations.requirements.nameEn')} error={errorFor(mut.error, 'name_en')}>
            <TextInput dir="ltr" lang="en" required maxLength={160} value={nameEn} onChange={(e) => setNameEn(e.target.value)} />
          </Field>
        </FormGrid>
        <Field label={`${t('organizations.requirements.displayOrder')} ${t('ui.optional')}`} hint={t('organizations.requirements.displayOrderHint')} error={errorFor(mut.error, 'display_order')}>
          <TextInput type="number" inputMode="numeric" min={0} max={100000} step={1} value={order} onChange={(e) => setOrder(e.target.value)} />
        </Field>
        <Toggle checked={isRequired} onChange={setIsRequired} label={t('organizations.requirements.isRequired')} hint={t('organizations.requirements.isRequiredHint')} />
        {requirement && (
          <Toggle checked={isActive} onChange={setIsActive} label={t('organizations.requirements.isActive')} hint={t('organizations.requirements.isActiveHint')} />
        )}
        <FormError error={mut.error} except={fieldNames} />
      </form>
    </Dialog>
  );
}
