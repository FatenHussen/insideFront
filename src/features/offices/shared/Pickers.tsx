import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { api } from '@/api';
import { errorMessage } from '@/api/errors';
import type { Package, PackageVersion } from '@/api/modules/commerce';
import { can } from '@/domain/rbac';
import { usePermissions } from '@/features/auth/sessionStore';
import { Field } from '@/components/ui/Dialog';
import { Select, TextInput } from '@/components/ui/Form';
import { fmtAmount, localName } from '@/lib/format';
import { FieldGroup, Picked, Suggestions, UUID_PATTERN, suggestionClass, useDebounced } from './forms';

/** An office, customer or listing chosen in a picker; `label` is null when only the id was typed. */
export interface PickedTarget { id: string; label: string | null }

/**
 * Choose an office by name (GET /organizations?search=, organizations.view). Without that
 * permission the staff member types the office UUID instead; the server checks it either way.
 */
export function OrganizationPicker({ value, onChange, error, autoFocus }: {
  value: PickedTarget | null; onChange: (org: PickedTarget | null) => void; error?: string; autoFocus?: boolean;
}) {
  const { t } = useTranslation();
  const canSearch = can(usePermissions(), 'organizations.view');
  const [text, setText] = useState('');
  const term = useDebounced(text.trim());
  const q = useQuery({
    queryKey: ['organizations', 'picker', term],
    queryFn: () => api.offices.list({ search: term, per_page: 8 }),
    enabled: canSearch && !value && term.length >= 2,
    staleTime: 30_000,
  });

  if (!canSearch) return <IdInput label={t('commerce.picker.officeId')} hint={t('commerce.picker.officeIdHint')} value={value} onChange={onChange} error={error} autoFocus={autoFocus} />;

  return (
    <FieldGroup label={t('commerce.picker.office')} error={error}>
      {value ? <Picked onChange={() => { onChange(null); setText(''); }}>{value.label ?? value.id}</Picked> : (
        <>
          <TextInput type="search" autoFocus={autoFocus} aria-label={t('commerce.picker.office')} placeholder={t('commerce.picker.searchOffice')}
            value={text} onChange={(e) => setText(e.target.value)} />
          {term.length >= 2 && (
            <Suggestions loading={q.isFetching} error={q.error} count={q.data?.data.length}>
              {q.data?.data.map((o) => (
                <li key={o.id}>
                  <button type="button" className={suggestionClass} onClick={() => onChange({ id: o.id, label: o.commercial_name })}>
                    <span className="font-medium text-ink-950">{o.commercial_name}</span>
                    <span className="text-xs text-ink-500">
                      {t(`organizations.verificationStatus.${o.verification_status}`, { defaultValue: o.verification_status })}
                      {o.account_status === 'suspended' && ` · ${t('commerce.picker.suspended')}`}
                    </span>
                  </button>
                </li>
              ))}
            </Suggestions>
          )}
        </>
      )}
    </FieldGroup>
  );
}

/**
 * Choose an active customer account by name, email or full phone number (GET /customers?search=,
 * customers.view), or type its UUID without that permission.
 */
export function OwnerPicker({ value, onChange, error }: {
  value: PickedTarget | null; onChange: (owner: PickedTarget | null) => void; error?: string;
}) {
  const { t } = useTranslation();
  const canSearch = can(usePermissions(), 'customers.view');
  const [text, setText] = useState('');
  const term = useDebounced(text.trim());
  const q = useQuery({
    queryKey: ['customers', 'picker', term],
    queryFn: () => api.team.customers({ search: term, status: 'active', per_page: 8 }),
    enabled: canSearch && !value && term.length >= 2,
    staleTime: 30_000,
  });

  if (!canSearch) return <IdInput label={t('commerce.picker.ownerId')} hint={t('commerce.picker.ownerIdHint')} value={value} onChange={onChange} error={error} />;

  return (
    <FieldGroup label={t('commerce.picker.owner')} error={error}>
      {value ? <Picked onChange={() => { onChange(null); setText(''); }}>{value.label ?? value.id}</Picked> : (
        <>
          <TextInput type="search" aria-label={t('commerce.picker.owner')} placeholder={t('commerce.picker.searchOwner')}
            value={text} maxLength={100} onChange={(e) => setText(e.target.value)} />
          {term.length >= 2 && (
            <Suggestions loading={q.isFetching} error={q.error} count={q.data?.data.length}>
              {q.data?.data.map((c) => {
                const name = c.display_name || t('commerce.picker.unnamed');
                return (
                  <li key={c.id}>
                    <button type="button" className={suggestionClass} onClick={() => onChange({ id: c.id, label: c.display_name || c.phone_masked || c.id })}>
                      <span className="font-medium text-ink-950">{name}</span>
                      <span className="text-xs text-ink-500"><bdi dir="ltr" className="num">{c.phone_masked}</bdi>{c.email && <> · <bdi>{c.email}</bdi></>}</span>
                    </button>
                  </li>
                );
              })}
            </Suggestions>
          )}
        </>
      )}
    </FieldGroup>
  );
}

/**
 * Choose a listing by reference or title (GET /listings?search=, listings.view), or type its
 * UUID without that permission. Only a public listing can be promoted; the server checks it.
 */
export function ListingPicker({ value, onChange, error, autoFocus }: {
  value: PickedTarget | null; onChange: (listing: PickedTarget | null) => void; error?: string; autoFocus?: boolean;
}) {
  const { t } = useTranslation();
  const canSearch = can(usePermissions(), 'listings.view');
  const [text, setText] = useState('');
  const term = useDebounced(text.trim());
  const q = useQuery({
    queryKey: ['listings', 'picker', term],
    queryFn: () => api.moderation.listings({ search: term, per_page: 8 }),
    enabled: canSearch && !value && term.length >= 2,
    staleTime: 30_000,
  });

  if (!canSearch) return <IdInput label={t('commerce.picker.listingId')} hint={t('commerce.picker.listingIdHint')} value={value} onChange={onChange} error={error} autoFocus={autoFocus} />;

  return (
    <FieldGroup label={t('commerce.picker.listing')} error={error}>
      {value ? <Picked onChange={() => { onChange(null); setText(''); }}>{value.label ?? value.id}</Picked> : (
        <>
          <TextInput type="search" autoFocus={autoFocus} aria-label={t('commerce.picker.listing')} placeholder={t('commerce.picker.searchListing')}
            value={text} onChange={(e) => setText(e.target.value)} />
          {term.length >= 2 && (
            <Suggestions loading={q.isFetching} error={q.error} count={q.data?.data.length}>
              {q.data?.data.map((l) => (
                <li key={l.id}>
                  <button type="button" className={suggestionClass} onClick={() => onChange({ id: l.id, label: l.title ? `${l.reference} · ${l.title}` : l.reference })}>
                    <span className="num font-medium text-ink-950">{l.reference}</span>
                    <span className="text-xs text-ink-500">{l.title ?? '—'}{!l.is_public && ` · ${t('commerce.picker.notPublic')}`}</span>
                  </button>
                </li>
              ))}
            </Suggestions>
          )}
        </>
      )}
    </FieldGroup>
  );
}

function IdInput({ label, hint, value, onChange, error, autoFocus }: {
  label: string; hint: string; value: PickedTarget | null; onChange: (v: PickedTarget | null) => void; error?: string; autoFocus?: boolean;
}) {
  return (
    <Field label={label} hint={hint} error={error}>
      <TextInput dir="ltr" required autoFocus={autoFocus} pattern={UUID_PATTERN} value={value?.id ?? ''}
        onChange={(e) => { const id = e.target.value.trim(); onChange(id ? { id, label: null } : null); }} />
    </Field>
  );
}

export interface VersionOption { version: PackageVersion; pkg: Package }

/**
 * Every package with all its versions (GET /packages, up to 100), for version pickers and for
 * naming a package_version_id in lists. Needs packages.view; without it `allowed` is false.
 */
export function usePackageCatalog() {
  const allowed = can(usePermissions(), 'packages.view');
  const query = useQuery({
    queryKey: ['packages', 'catalog'],
    queryFn: () => api.commerce.packages({ per_page: 100 }),
    enabled: allowed,
    staleTime: 60_000,
  });
  const packages = query.data?.data ?? [];
  const byVersion = new Map<string, VersionOption>();
  for (const pkg of packages) for (const version of pkg.versions ?? []) byVersion.set(version.id, { version, pkg });
  return { allowed, query, packages, find: (id: string) => byVersion.get(id) };
}

/** "Gold · v2 · $150.00" */
export const versionLabel = ({ pkg, version }: VersionOption) =>
  `${localName(pkg)} · v${version.version_number} · ${fmtAmount(version.price_amount, version.price_currency)}`;

/**
 * Choose a published package version, grouped by package (only a published version can be
 * subscribed to or discounted). Without packages.view the staff member types the UUID.
 */
export function PackageVersionSelect({ value, onChange, error }: {
  value: string; onChange: (id: string, option: VersionOption | undefined) => void; error?: string;
}) {
  const { t } = useTranslation();
  const catalog = usePackageCatalog();

  if (!catalog.allowed) {
    return (
      <Field label={t('commerce.picker.versionId')} hint={t('commerce.picker.versionIdHint')} error={error}>
        <TextInput dir="ltr" required pattern={UUID_PATTERN} value={value} onChange={(e) => onChange(e.target.value.trim(), undefined)} />
      </Field>
    );
  }

  const groups = catalog.packages
    .map((pkg) => ({ pkg, versions: (pkg.versions ?? []).filter((v) => v.status === 'published') }))
    .filter((g) => g.versions.length > 0);
  const loading = catalog.query.isPending;
  const hint = !loading && !catalog.query.isError && groups.length === 0 ? t('commerce.picker.noPublishedVersions') : undefined;

  return (
    <Field label={t('commerce.subscriptions.version')} error={error ?? (catalog.query.isError ? errorMessage(catalog.query.error) : undefined)} hint={hint}>
      <Select required value={value} disabled={loading} onChange={(e) => onChange(e.target.value, catalog.find(e.target.value))}>
        <option value="" disabled>{loading ? t('common.loading') : t('commerce.picker.chooseVersion')}</option>
        {groups.map(({ pkg, versions }) => (
          <optgroup key={pkg.id} label={pkg.is_active ? localName(pkg) : `${localName(pkg)} (${t('commerce.packages.inactive')})`}>
            {versions.map((version) => <option key={version.id} value={version.id}>{versionLabel({ pkg, version })}</option>)}
          </optgroup>
        ))}
      </Select>
    </Field>
  );
}
