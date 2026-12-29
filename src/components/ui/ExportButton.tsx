import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Download } from 'lucide-react';
import type { DownloadedFile } from '@/api/transport';
import { saveBlob } from '@/lib/download';
import { fmtNumber } from '@/lib/format';
import { errorMessage } from '@/api/errors';
import { Button } from './Button';

/**
 * Runs an export (CSV) and saves the file. When the server capped the rows
 * (X-Export-Truncated) the user is told to narrow the filters.
 */
export function ExportButton({ run, label, size = 'sm', variant = 'secondary' }: {
  run: () => Promise<DownloadedFile>; label?: string; size?: 'sm' | 'md'; variant?: 'secondary' | 'ghost' | 'primary';
}) {
  const { t } = useTranslation();
  const [note, setNote] = useState<string | null>(null);
  const m = useMutation({
    mutationFn: run,
    onMutate: () => setNote(null),
    onSuccess: (f) => {
      saveBlob(f.blob, f.filename);
      if (f.truncated) setNote(t('ui.exportTruncated', { n: fmtNumber(f.rowCount ?? 0) }));
    },
  });
  return (
    <span className="inline-flex flex-col items-end gap-1">
      <Button size={size} variant={variant} loading={m.isPending} onClick={() => m.mutate()}>
        <Download />{m.isPending ? t('ui.exporting') : label ?? t('ui.export')}
      </Button>
      {m.isError && <span role="alert" className="max-w-xs text-end text-xs text-red-700">{errorMessage(m.error)}</span>}
      {note && <span role="status" className="max-w-xs text-end text-xs text-amber-700">{note}</span>}
    </span>
  );
}
