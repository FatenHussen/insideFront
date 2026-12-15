import i18n from '@/i18n';

const locale = () => (i18n.language === 'en' ? 'en-US' : 'ar-SY-u-nu-latn');

export const fmtNumber = (n: number) => new Intl.NumberFormat(locale()).format(n);
export const fmtUsd = (n: number) =>
  '$' + new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(n);
/** An amount in its own currency (USD, SYP…); falls back to "amount CODE" for unknown codes. */
export function fmtMoney(amount: number, currency: string) {
  try {
    return new Intl.NumberFormat(locale(), { style: 'currency', currency, maximumFractionDigits: 0 }).format(amount);
  } catch {
    return `${fmtNumber(amount)} ${currency}`;
  }
}
export const fmtBytes = (n: number) => (n >= 1_048_576 ? `${fmtNumber(Math.round(n / 104_857.6) / 10)} MB` : `${fmtNumber(Math.max(1, Math.round(n / 1024)))} KB`);
export const fmtDateTime = (iso: string) =>
  new Intl.DateTimeFormat(locale(), { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso));

export function fmtRelative(iso: string) {
  const diff = (new Date(iso).getTime() - Date.now()) / 1000;
  const rtf = new Intl.RelativeTimeFormat(locale(), { numeric: 'auto' });
  const abs = Math.abs(diff);
  if (abs < 3600) return rtf.format(Math.round(diff / 60), 'minute');
  if (abs < 86400) return rtf.format(Math.round(diff / 3600), 'hour');
  return rtf.format(Math.round(diff / 86400), 'day');
}

export const hoursBetween = (a: string, b: string) => Math.round((new Date(b).getTime() - new Date(a).getTime()) / 3_600_000);
