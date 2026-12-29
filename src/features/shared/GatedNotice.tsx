import { useTranslation } from 'react-i18next';
import { Lock } from 'lucide-react';
import { PaneFill } from '@/components/ui/Section';

/** Shown when a D2/D3 list returns 404 because its server gate is still closed. */
export function GatedNotice({ phase, flag }: { phase: 'D2' | 'D3'; flag: string }) {
  const { t } = useTranslation();
  return (
    <PaneFill className="min-h-[320px]">
      <div className="flex flex-col items-center gap-3 px-6 py-16 text-center">
        <Lock className="size-6 text-ink-400" aria-hidden />
        <p className="text-[15px] font-semibold text-ink-950">{t('ui.gatedTitle')}</p>
        <p className="max-w-md text-[13px] text-ink-500">{t('ui.gatedHint', { phase, flag })}</p>
      </div>
    </PaneFill>
  );
}

export const isGated = (error: unknown) =>
  !!error && typeof error === 'object' && 'status' in error && (error as { status: number }).status === 404;
