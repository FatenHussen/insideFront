import i18n from '@/i18n';

const locale = () => (i18n.language === 'en' ? 'en-US' : 'ar-SY-u-nu-latn');

export const fmtNumber = (n: number) => new Intl.NumberFormat(locale()).format(n);
export const fmtCompact = (n: number) =>
  new Intl.NumberFormat(locale(), { notation: 'compact', maximumFractionDigits: 1 }).format(n);
/** `ratio` is 0–1. */
export const fmtPercent = (ratio: number, digits = 1) =>
  new Intl.NumberFormat(locale(), { style: 'percent', maximumFractionDigits: digits, minimumFractionDigits: 0 }).format(ratio);
export const fmtDelta = (ratio: number) =>
  new Intl.NumberFormat(locale(), { style: 'percent', maximumFractionDigits: 1, signDisplay: 'exceptZero' }).format(ratio);
/** A signed plain number, e.g. a difference in percentage points. */
export const fmtSigned = (n: number) =>
  new Intl.NumberFormat(locale(), { maximumFractionDigits: 1, signDisplay: 'exceptZero' }).format(n);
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

export const fmtDate = (iso: string) => new Intl.DateTimeFormat(locale(), { dateStyle: 'medium' }).format(new Date(iso));
export const fmtTime = (iso: string) => new Intl.DateTimeFormat(locale(), { timeStyle: 'short' }).format(new Date(iso));
/** A day heading: "today" and "yesterday" by name, any other day in full. */
export function fmtDay(iso: string) {
  const midnight = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const ago = Math.round((midnight(new Date()) - midnight(new Date(iso))) / 86_400_000);
  if (ago === 0 || ago === 1) return new Intl.RelativeTimeFormat(locale(), { numeric: 'auto' }).format(-ago, 'day');
  return new Intl.DateTimeFormat(locale(), { dateStyle: 'full' }).format(new Date(iso));
}
/** A decimal the API sends as a string ("1500.00"), in its currency. */
export const fmtAmount = (amount: string | number | null | undefined, currency?: string | null) =>
  amount === null || amount === undefined || amount === '' ? '—' : fmtMoney(Number(amount), currency ?? 'USD');

export function fmtRelative(iso: string) {
  const diff = (new Date(iso).getTime() - Date.now()) / 1000;
  const rtf = new Intl.RelativeTimeFormat(locale(), { numeric: 'auto' });
  const abs = Math.abs(diff);
  if (abs < 3600) return rtf.format(Math.round(diff / 60), 'minute');
  if (abs < 86400) return rtf.format(Math.round(diff / 3600), 'hour');
  return rtf.format(Math.round(diff / 86400), 'day');
}

/** A catalog record's name in the current language, falling back to the other one. */
export const localName = (o: { name_ar: string; name_en: string }) =>
  (i18n.language === 'en' ? o.name_en || o.name_ar : o.name_ar || o.name_en);

export const hoursBetween = (a: string, b: string) => Math.round((new Date(b).getTime() - new Date(a).getTime()) / 3_600_000);
