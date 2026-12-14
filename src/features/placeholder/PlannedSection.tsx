import { useTranslation } from 'react-i18next';
import type { NavItem } from '@/app/navigation';
import { PageHeader } from '@/components/ui/PageHeader';
import { PaneFill } from '@/components/ui/Section';
import { Badge } from '@/components/ui/Badge';

/** Routed + permission-guarded shell for sections scheduled in later steps. */
export function PlannedSection({ item }: { item: NavItem }) {
  const { t } = useTranslation();
  return (
    <>
      <PageHeader icon={item.icon} title={t(`nav.${item.key}`)} meta={<Badge tone="ink">{item.phase}</Badge>} />
      <PaneFill className="min-h-[420px]">
        <div className="flex flex-col items-center gap-4 px-6 py-16 text-center">
          <div className="grid size-14 place-items-center rounded-2xl border border-line bg-surface text-ink-500 shadow-[var(--shadow-card)]">
            <item.icon className="size-6" aria-hidden />
          </div>
          <div className="space-y-1.5">
            <p className="text-[15px] font-semibold text-ink-950">{t('common.comingSoon')}</p>
            <p className="text-[13px] text-ink-500">{t('common.phaseLabel')}: <span className="font-medium text-ink-700">{item.phase}</span></p>
          </div>
          <div className="flex flex-wrap justify-center gap-1.5">
            {item.requirements.map((r) => <Badge key={r} className="num">{r}</Badge>)}
          </div>
        </div>
      </PaneFill>
    </>
  );
}
