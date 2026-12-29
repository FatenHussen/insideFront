/**
 * `<input type="datetime-local">` speaks the browser's local wall time without a zone;
 * the API speaks ISO instants. These convert between the two.
 */

const pad = (n: number) => String(n).padStart(2, '0');

/** An ISO instant as a datetime-local value ("2027-01-15T09:30") in local time; '' when missing or invalid. */
export function toLocalInput(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** A datetime-local value (local time) as an ISO instant; null when empty or invalid. */
export function fromLocalInput(value: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(value)) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

/** The current minute plus `minutes`, as a datetime-local value (for `min` and defaults). */
export function localInputFromNow(minutes = 0): string {
  return toLocalInput(new Date(Date.now() + minutes * 60_000).toISOString());
}

/** True when both values are set and `end` is not after `start`. */
export function endsTooEarly(start: string, end: string): boolean {
  const a = fromLocalInput(start);
  const b = fromLocalInput(end);
  return a !== null && b !== null && new Date(b).getTime() <= new Date(a).getTime();
}
