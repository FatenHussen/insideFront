import { useState } from 'react';
import { ListingPicker, OrganizationPicker, type PickedTarget } from '@/features/offices/shared/Pickers';

/**
 * Pick the listing (by reference or title) or office (by name) a banner or campaign link opens,
 * instead of pasting its UUID. Staff who cannot search listings or offices type the UUID,
 * as the pickers already do. The form keeps only the id; the label lives here.
 */
export function TargetPicker({ kind, id, onChange, error }: {
  kind: 'listing' | 'organization'; id: string; onChange: (id: string) => void; error?: string;
}) {
  const [label, setLabel] = useState<string | null>(null);
  const value: PickedTarget | null = id ? { id, label } : null;
  const change = (picked: PickedTarget | null) => { setLabel(picked?.label ?? null); onChange(picked?.id ?? ''); };
  return kind === 'listing'
    ? <ListingPicker value={value} onChange={change} error={error} />
    : <OrganizationPicker value={value} onChange={change} error={error} />;
}
