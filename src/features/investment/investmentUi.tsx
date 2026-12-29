import type { ReactNode } from 'react';
import { useMutation } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Download, FileText } from 'lucide-react';
import { can } from '@/domain/rbac';
import { usePermissions } from '@/features/auth/sessionStore';
import { TabLinks } from '@/components/ui/Tabs';
import { Badge, type Tone } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { ProtectedImage } from '@/components/domain/ProtectedImage';
import { errorMessage } from '@/api/errors';
import { saveBlob } from '@/lib/download';
import { fmtBytes } from '@/lib/format';

const STATUS_TONES: Record<string, Tone> = {
  draft: 'neutral', pending_review: 'sky', published: 'green', rejected: 'red', changes_requested: 'amber',
  approved: 'green', open: 'sky', decided: 'neutral', available: 'green', reserved: 'amber', sold: 'neutral',
};

/** Status of a project, opportunity, update, review task or unit. */
export function InvestmentBadge({ status }: { status: string }) {
  const { t } = useTranslation();
  return <Badge tone={STATUS_TONES[status] ?? 'neutral'} dot>{t(`investments.status.${status}`, { defaultValue: status })}</Badge>;
}

/** An enum value under `investments.<group>.<value>`, or the raw value. */
export function useEnumLabel() {
  const { t } = useTranslation();
  return (group: string, value: string | null | undefined) => (value ? t(`investments.${group}.${value}`, { defaultValue: value }) : '—');
}

/** `{ ar, en }` in the current language. */
export function useLocalText() {
  const { i18n } = useTranslation();
  return (v: { ar: string; en: string } | null | undefined) => (v ? (i18n.language === 'en' ? v.en || v.ar : v.ar || v.en) : '—');
}

/** Section tabs, each shown only with the permission its list route needs (§30). */
export function InvestmentTabs() {
  const { t } = useTranslation();
  const permissions = usePermissions();
  const canView = can(permissions, 'investments.view');
  return (
    <TabLinks items={[
      ...(canView ? [
        { to: '/investment', label: t('investments.tabs.projects'), end: true },
        { to: '/investment/opportunities', label: t('investments.tabs.opportunities') },
      ] : []),
      ...(can(permissions, 'investments.review') ? [{ to: '/investment/reviews', label: t('investments.tabs.reviews') }] : []),
      ...(can(permissions, 'investment_interests.export') ? [{ to: '/investment/interests', label: t('investments.tabs.interests') }] : []),
      ...(can(permissions, 'investment_disclaimer.manage') ? [{ to: '/investment/disclaimers', label: t('investments.tabs.disclaimers') }] : []),
    ]} />
  );
}

export interface FileLike { id: string; mime_type: string; original_name?: string | null; size_bytes?: number | null }

/**
 * Protected files of a project or opportunity: images inline (click opens full size),
 * other files (PDF plans, studies) as a download button. Every file loads with the bearer token.
 */
export function FileGallery({ files, scope, load, empty, renderExtra }: {
  files: FileLike[];
  /** Part of the blob cache key, e.g. ['investment-project', id]. */
  scope: readonly unknown[];
  load: (fileId: string) => Promise<Blob>;
  empty?: string;
  /** Extra controls next to a file (delete, visibility…). */
  renderExtra?: (file: FileLike) => ReactNode;
}) {
  const { t } = useTranslation();
  if (files.length === 0) return empty ? <p className="text-[13px] text-ink-500">{empty}</p> : null;
  const images = files.filter((f) => f.mime_type.startsWith('image/'));
  const others = files.filter((f) => !f.mime_type.startsWith('image/'));
  return (
    <div className="space-y-3">
      {images.length > 0 && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
          {images.map((f) => (
            <figure key={f.id} className="space-y-1.5">
              <ProtectedImage queryKey={[...scope, f.id]} load={() => load(f.id)} alt={f.original_name ?? t('investments.fileKind.image')}
                className="aspect-[4/3] w-full rounded-lg border border-line" />
              {(f.original_name || renderExtra) && (
                <figcaption className="flex items-center justify-between gap-2 text-xs text-ink-500">
                  <span className="truncate">{f.original_name}</span>
                  {renderExtra?.(f)}
                </figcaption>
              )}
            </figure>
          ))}
        </div>
      )}
      {others.length > 0 && (
        <ul className="divide-y divide-line rounded-lg border border-line">
          {others.map((f) => (
            <li key={f.id} className="flex flex-wrap items-center justify-between gap-3 px-3 py-2.5 text-[13px]">
              <span className="flex min-w-0 items-center gap-2">
                <FileText className="size-4 shrink-0 text-ink-400" aria-hidden />
                <span className="truncate">{f.original_name ?? t('investments.fileKind.document')}</span>
                {f.size_bytes ? <span className="num shrink-0 text-xs text-ink-500">{fmtBytes(f.size_bytes)}</span> : null}
              </span>
              <span className="flex items-center gap-2">
                {renderExtra?.(f)}
                <DownloadFile name={f.original_name ?? `${f.id}.pdf`} load={() => load(f.id)} />
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function DownloadFile({ name, load }: { name: string; load: () => Promise<Blob> }) {
  const { t } = useTranslation();
  const m = useMutation({ mutationFn: load, onSuccess: (b) => saveBlob(b, name) });
  return (
    <span className="inline-flex flex-col items-end">
      <Button size="sm" loading={m.isPending} onClick={() => m.mutate()}><Download />{t('ui.download')}</Button>
      {m.isError && <span role="alert" className="text-xs text-red-700">{errorMessage(m.error)}</span>}
    </span>
  );
}
