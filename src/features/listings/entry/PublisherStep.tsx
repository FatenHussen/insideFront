import { useState, type ReactNode } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Building2, User } from 'lucide-react';
import { api } from '@/api';
import type { ListingCreateInput, PublisherType } from '@/api/modules/listingEntry';
import type { StaffListing } from '@/api/modules/moderation';
import { can } from '@/domain/rbac';
import type { PublicCatalogResource } from '@/domain/types';
import { usePermissions } from '@/features/auth/sessionStore';
import { OrganizationPicker, OwnerPicker, type PickedTarget } from '@/features/offices/shared/Pickers';
import { isUuid } from '@/features/offices/shared/forms';
import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Dialog';
import { errorFor, FormGrid, Select } from '@/components/ui/Form';
import { ActionBar, GUTTER, Section, SectionHeader } from '@/components/ui/Section';
import { errorMessage } from '@/api/errors';
import { localName } from '@/lib/format';
import { cn } from '@/lib/cn';
import { workingRevision } from './draft';
import { EntryError, useCatalogList, useStoreListing, type StepProps } from './shared';

const FIELDS = ['owner_user_id', 'organization_id', 'property_type_id', 'purpose_id'];

/** Step 1 of a new listing: whose it is, the property type and the purpose. */
export function NewPublisherStep({ onCreated }: { onCreated: (listing: StaffListing) => void }) {
  const { t } = useTranslation();
  const store = useStoreListing();
  const [publisher, setPublisher] = useState<PublisherType>('owner');
  const [target, setTarget] = useState<PickedTarget | null>(null);
  const [typeId, setTypeId] = useState('');
  const [purposeId, setPurposeId] = useState('');
  const create = useMutation({
    mutationFn: () => {
      const property = { property_type_id: typeId, purpose_id: purposeId };
      const input: ListingCreateInput = publisher === 'owner'
        ? { publisher_type: 'owner', owner_user_id: target!.id, ...property }
        : { publisher_type: 'office', organization_id: target!.id, ...property };
      return api.listingEntry.create(input);
    },
    onSuccess: (listing) => { store(listing); onCreated(listing); },
  });
  const choose = (type: PublisherType) => { if (type !== publisher) { setPublisher(type); setTarget(null); create.reset(); } };
  const pick = (value: PickedTarget | null) => { setTarget(value); create.reset(); };
  const valid = !!target && isUuid(target.id) && !!typeId && !!purposeId;

  return (
    <form onSubmit={(e) => { e.preventDefault(); if (valid) create.mutate(); }}>
      <Section>
        <SectionHeader title={t('listingEntry.publisher.title')} description={t('listingEntry.publisher.hint')} />
        <div className={cn('max-w-3xl space-y-5 pb-6', GUTTER)}>
          <div role="radiogroup" aria-label={t('listingEntry.publisher.type')} className="grid gap-3 sm:grid-cols-2">
            {([['owner', User], ['office', Building2]] as const).map(([type, Icon]) => (
              <label key={type} className={cn(
                'flex cursor-pointer items-center gap-3 rounded-xl border px-4 py-3 transition-colors has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-brand-600/25',
                publisher === type ? 'border-brand-500 bg-brand-50' : 'border-line-strong hover:bg-ink-100/40',
              )}>
                <input type="radio" name="publisher_type" className="sr-only" checked={publisher === type} onChange={() => choose(type)} />
                <Icon className="size-5 shrink-0 text-ink-500" aria-hidden />
                <span>
                  <span className="block text-[13.5px] font-medium text-ink-950">{t(`listingEntry.publisher.${type}`)}</span>
                  <span className="block text-xs text-ink-500">{t(`listingEntry.publisher.${type}Hint`)}</span>
                </span>
              </label>
            ))}
          </div>
          {publisher === 'owner'
            ? <OwnerPicker key="owner" value={target} onChange={pick} error={errorFor(create.error, 'owner_user_id')} />
            : <OrganizationPicker key="office" value={target} onChange={pick} error={errorFor(create.error, 'organization_id')} />}
        </div>
      </Section>
      <PropertyFields typeId={typeId} purposeId={purposeId} onType={setTypeId} onPurpose={setPurposeId} error={create.error} />
      <ActionBar>
        <div className="me-auto"><EntryError error={create.error} publisher={publisher} except={FIELDS} /></div>
        <Button type="submit" variant="primary" loading={create.isPending} disabled={!valid}>{t('listingEntry.create')}</Button>
      </ActionBar>
    </form>
  );
}

/** Step 1 of an existing draft: the publisher is fixed; the type and purpose may still change. */
export function PublisherStep({ listing, go }: StepProps) {
  const { t } = useTranslation();
  const store = useStoreListing();
  const payload = workingRevision(listing)?.payload ?? {};
  const saved = { type: String(payload.property_type_id ?? listing.property_type_id ?? ''), purpose: String(payload.purpose_id ?? listing.purpose_id ?? '') };
  const [typeId, setTypeId] = useState(saved.type);
  const [purposeId, setPurposeId] = useState(saved.purpose);
  const save = useMutation({
    mutationFn: () => api.listingEntry.updateDraft(listing.id, {
      ...(typeId !== saved.type ? { property_type_id: typeId } : {}),
      ...(purposeId !== saved.purpose ? { purpose_id: purposeId } : {}),
    }),
    onSuccess: (l) => { store(l); go('details'); },
  });
  const changed = typeId !== saved.type || purposeId !== saved.purpose;

  return (
    <form onSubmit={(e) => { e.preventDefault(); if (changed) save.mutate(); else go('details'); }}>
      <Section>
        <SectionHeader title={t('listingEntry.steps.publisher')} description={t('listingEntry.publisher.fixed')} />
        <p className={cn('flex items-center gap-2 pb-6 text-[13.5px] font-medium text-ink-950', GUTTER)}>
          {listing.publisher_type === 'owner' ? <User className="size-4 text-ink-400" aria-hidden /> : <Building2 className="size-4 text-ink-400" aria-hidden />}
          <PublisherName listing={listing} />
        </p>
      </Section>
      <PropertyFields typeId={typeId} purposeId={purposeId} onType={setTypeId} onPurpose={setPurposeId} error={save.error}
        hint={typeId !== saved.type ? t('listingEntry.publisher.typeChange') : undefined} />
      <ActionBar>
        <div className="me-auto"><EntryError error={save.error} publisher={listing.publisher_type} except={FIELDS} /></div>
        <Button type="submit" variant="primary" loading={save.isPending} disabled={!typeId || !purposeId}>{t('listingEntry.next')}</Button>
      </ActionBar>
    </form>
  );
}

function PropertyFields({ typeId, purposeId, onType, onPurpose, error, hint }: {
  typeId: string; purposeId: string; onType: (id: string) => void; onPurpose: (id: string) => void; error: unknown; hint?: ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <Section>
      <SectionHeader title={t('listingEntry.publisher.property')} />
      <div className={cn('max-w-3xl space-y-3 pb-6', GUTTER)}>
        <FormGrid>
          <CatalogSelect resource="property-types" field="property_type_id" value={typeId} onChange={onType} error={error} />
          <CatalogSelect resource="property-purposes" field="purpose_id" value={purposeId} onChange={onPurpose} error={error} />
        </FormGrid>
        {hint && <p role="status" className="text-xs text-amber-700">{hint}</p>}
      </div>
    </Section>
  );
}

function CatalogSelect({ resource, field, value, onChange, error }: {
  resource: PublicCatalogResource; field: string; value: string; onChange: (id: string) => void; error: unknown;
}) {
  const { t } = useTranslation();
  const q = useCatalogList(resource);
  return (
    <Field label={t(`review.fields.${field}`)} error={errorFor(error, field) ?? (q.isError ? errorMessage(q.error) : undefined)}>
      <Select required value={value} disabled={q.isPending} onChange={(e) => onChange(e.target.value)}>
        <option value="" disabled>{q.isPending ? t('common.loading') : t('listingEntry.publisher.choose')}</option>
        {q.data?.map((item) => <option key={item.id} value={item.id}>{localName(item)}</option>)}
      </Select>
    </Field>
  );
}

/** The owner's or office's name when the staff member may see it, else the publisher type. */
export function PublisherName({ listing }: { listing: StaffListing }) {
  const { t } = useTranslation();
  const permissions = usePermissions();
  const owner = listing.publisher_type === 'owner';
  const id = owner ? listing.owner_user_id : listing.organization_id;
  const q = useQuery({
    queryKey: ['listing-entry', 'publisher', id],
    queryFn: async () => (owner
      ? await api.team.customer(id!).then((c) => c.display_name || c.phone_masked)
      : (await api.offices.get(id!)).organization.commercial_name),
    enabled: !!id && can(permissions, owner ? 'customers.view' : 'organizations.view'),
    staleTime: 5 * 60_000,
  });
  const type = t(`listingEntry.publisher.${listing.publisher_type}`);
  return <span>{q.data ? <><bdi>{q.data}</bdi> <span className="font-normal text-ink-500">({type})</span></> : type}</span>;
}
