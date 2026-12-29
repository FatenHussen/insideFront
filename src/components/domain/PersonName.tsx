import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/cn';

/** Who the person is to the screen; it words the fallback ("Unnamed seeker"). */
export type PersonRole = 'customer' | 'seeker' | 'owner' | 'registrant';

/**
 * A customer's `display_name`, which may be null: new customers verify their phone first and
 * can skip the name step. Use this wherever a customer name is shown, so a missing name never
 * renders as "null" or a blank. The fallback names the role and, when the object carries one,
 * adds the masked phone so staff can still tell people apart.
 */
export function PersonName({ name, role, phoneMasked, className }: {
  name: string | null | undefined; role: PersonRole; phoneMasked?: string | null; className?: string;
}) {
  const { t } = useTranslation();
  const clean = name?.trim();
  if (clean) return <bdi className={className}>{clean}</bdi>;
  return (
    <span className={cn('text-ink-500', className)}>
      {t(`people.unnamed.${role}`)}
      {phoneMasked && <> · <bdi dir="ltr" className="num">{phoneMasked}</bdi></>}
    </span>
  );
}
