import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ArrowRight, Bot, Building2, ClipboardList, Coins, Handshake, Home, KeyRound, Megaphone, Package, Settings2, Sparkles, TrendingUp, UserRound, UserX, Users,
  type LucideIcon,
} from 'lucide-react';
import type { AuditLogEntry, SensitiveAccessEntry } from '@/domain/types';
import { useStaffDirectory } from '@/features/lookups';
import { Avatar } from '@/components/ui/Avatar';
import i18n from '@/i18n';
import { fmtDate, fmtDateTime, fmtNumber } from '@/lib/format';
import { cn } from '@/lib/cn';
import { actorKind, changesOf, eventKey, isTechnical, targetKey, toneOf, type Change, type EventGroup } from './vocabulary';

export const GROUP_ICONS: Record<EventGroup, LucideIcon> = {
  staffAccess: KeyRound, team: Users, customers: UserRound, listings: Home, requests: ClipboardList, brokerage: Handshake, services: Sparkles,
  offices: Building2, commerce: Package, payments: Coins, content: Megaphone, investments: TrendingUp, system: Settings2,
};

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const shortId = (id: string | null) => (id ? id.slice(0, 8) : '—');

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const ISO_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

/** Turns the log's codes into words. A code without a translation is shown as it was stored. */
export function useWords() {
  const { t } = useTranslation();
  const staff = useStaffDirectory();

  const event = (code: string) => t(`audit.events.${eventKey(code)}`, { defaultValue: code });
  const target = (type: string) => t(`audit.targets.${targetKey(type)}`, { defaultValue: type.split('\\').pop() });
  const key = (k: string) => t(`audit.keys.${k}`, { defaultValue: k.replaceAll('_', ' ') });
  const purpose = (p: string) => t(`audit.purposes.${p.trim().replaceAll(' ', '_')}`, { defaultValue: p, nsSeparator: false, keySeparator: '.' });

  const value = (v: unknown, k = ''): string => {
    if (v === null || v === undefined || v === '') return t('audit.emptyValue');
    if (typeof v === 'boolean') return t(v ? 'ui.yes' : 'ui.no');
    if (typeof v === 'number') return fmtNumber(v);
    if (Array.isArray(v)) {
      if (!v.length) return t('audit.emptyValue');
      if (/fields$|^changed$/.test(k)) return v.map((x) => key(String(x))).join(t('common.comma'));
      if (v.some((x) => typeof x === 'object' || UUID.test(String(x)))) return t('audit.items', { n: fmtNumber(v.length) });
      return v.map((x) => value(x)).join(t('common.comma'));
    }
    if (isObject(v)) {
      if ('ar' in v && 'en' in v) return value(v[i18n.language === 'en' ? 'en' : 'ar'] ?? v.ar ?? v.en);
      const parts = Object.entries(v).filter(([, x]) => x !== null && x !== undefined);
      return parts.length ? parts.map(([x, y]) => `${key(x)}: ${value(y, x)}`).join(t('common.comma')) : t('audit.emptyValue');
    }
    const s = String(v);
    if (UUID.test(s)) return staff.name(s) ?? shortId(s);
    if (ISO_TIME.test(s) && !Number.isNaN(Date.parse(s))) return fmtDateTime(s);
    if (ISO_DAY.test(s)) return fmtDate(`${s}T00:00:00`);
    // Free text is never a code: only lower-case identifiers are looked up.
    return /^[a-z][a-z_-]*$/.test(s) ? t(`audit.values.${s}`, { defaultValue: s }) : s;
  };

  /** Lists of ids say nothing side by side, so they read as "2 added, 1 removed". */
  const listDiff = (c: Change): string | null => {
    const [a, b] = [c.before ?? [], c.after ?? []];
    if (!Array.isArray(a) || !Array.isArray(b) || ![...a, ...b].length || ![...a, ...b].every((x) => typeof x === 'string')) return null;
    const added = b.filter((x) => !a.includes(x)).length;
    const removed = a.filter((x) => !b.includes(x)).length;
    return [added && t('audit.added', { n: fmtNumber(added) }), removed && t('audit.removed', { n: fmtNumber(removed) })].filter(Boolean).join(t('common.comma')) || null;
  };

  const actor = (e: Pick<AuditLogEntry | SensitiveAccessEntry, 'actor_type' | 'actor_id'>, code?: string) => {
    const kind = actorKind(e.actor_type, code);
    const named = kind === 'staff' ? staff.name(e.actor_id) : null;
    return { kind, name: named ?? t(`audit.actors.${kind}`), hint: named || !e.actor_id ? t(`audit.actorHints.${kind}`) : shortId(e.actor_id), named: !!named };
  };

  return { t, event, target, key, value, purpose, listDiff, actor };
}
export type Words = ReturnType<typeof useWords>;

export function Actor({ words, entry, event }: { words: Words; entry: Pick<AuditLogEntry, 'actor_type' | 'actor_id'>; event?: string }) {
  const a = words.actor(entry, event);
  const Icon = { staff: UserRound, customer: UserRound, visitor: UserX, system: Bot }[a.kind];
  return (
    <span className="flex min-w-0 items-center gap-2.5 text-start">
      {a.named ? <Avatar name={a.name} size="sm" /> : (
        <span aria-hidden className="grid size-7 shrink-0 place-items-center rounded-full bg-ink-100 text-ink-500"><Icon className="size-3.5" /></span>
      )}
      <span className="min-w-0">
        <bdi className="block font-medium leading-snug text-ink-950">{a.name}</bdi>
        <bdi className="num block text-xs text-ink-500">{a.hint}</bdi>
      </span>
    </span>
  );
}

const TILES = { neutral: 'bg-ink-100 text-ink-600', amber: 'bg-amber-100/70 text-amber-700', red: 'bg-red-100/70 text-red-700' };

/** Icon of the area an event belongs to, coloured only when it deserves a second look. */
export function EventIcon({ icon: Icon, event }: { icon: LucideIcon; event: string }) {
  return <span aria-hidden className={cn('grid size-8 shrink-0 place-items-center rounded-[9px]', TILES[toneOf(event)])}><Icon className="size-4" /></span>;
}

export function Item({ words, type, id }: { words: Words; type: string | null; id: string | null }) {
  if (!type) return <span className="text-ink-400">—</span>;
  return (
    <span className="block">
      <span className="block leading-snug text-ink-800">{words.target(type)}</span>
      {id && <bdi dir="ltr" className="num text-xs text-ink-500">{shortId(id)}</bdi>}
    </span>
  );
}

/** "before → after"; the arrow follows the reading direction. */
export function FromTo({ words, change }: { words: Words; change: Change }) {
  const diff = words.listDiff(change);
  if (diff) return <span className="font-medium text-ink-900">{diff}</span>;
  return (
    <span className="inline-flex min-w-0 max-w-full flex-wrap items-center gap-x-1.5">
      <bdi className="line-clamp-1 break-all text-ink-500">{words.value(change.before, change.key)}</bdi>
      <ArrowRight className="size-3 shrink-0 text-ink-400 rtl:-scale-x-100" aria-hidden />
      <bdi className="line-clamp-1 break-all font-medium text-ink-900">{words.value(change.after, change.key)}</bdi>
    </span>
  );
}

const SHOWN = 2;
/** What identifies a new or deleted record best, in order. */
const NAMES = ['full_name', 'name', 'label', 'title', 'title_ar', 'name_ar', 'question_ar', 'username', 'status'];

/** The two most telling facts of an entry; the rest is one click away. */
export function Summary({ words, entry }: { words: Words; entry: AuditLogEntry }) {
  const { t } = words;
  const changes = changesOf(entry).filter((c) => !isTechnical(c.key));
  const edited = Object.keys(entry.before_values).length > 0 && Object.keys(entry.after_values).length > 0;
  const facts = Object.entries(entry.metadata).filter(([k, v]) => !isTechnical(k) && v !== null && v !== '' && !(Array.isArray(v) && !v.length));
  // The reason and the decision explain an action better than anything else.
  const rank = (k: string) => (/^(decision|resolution)$/.test(k) ? 0 : /reason|purpose|note$/.test(k) ? 1 : 2);
  facts.sort(([a], [b]) => rank(a) - rank(b));

  const lines: { key: string; node: ReactNode }[] = edited || !Object.keys(entry.after_values).concat(Object.keys(entry.before_values)).length
    ? changes.map((c) => ({ key: c.key, node: <FromTo words={words} change={c} /> }))
    : changes.toSorted((a, b) => order(a.key) - order(b.key))
      .map((c) => ({ key: c.key, node: <Plain>{words.value(c.after ?? c.before, c.key)}</Plain> }));
  const rows = [...lines, ...facts.map(([k, v]) => ({ key: `m:${k}`, node: <Plain>{words.value(v, k)}</Plain> }))];
  if (!rows.length) return <span className="text-ink-400">—</span>;
  return (
    <span className="block space-y-0.5 text-start text-[13px]">
      {rows.slice(0, SHOWN).map((r) => (
        <span key={r.key} className="flex min-w-0 items-baseline gap-1.5">
          <span className="shrink-0 text-ink-500">{words.key(r.key.replace(/^m:/, ''))}:</span>{r.node}
        </span>
      ))}
      {rows.length > SHOWN && <span className="block text-xs text-ink-500">{t('audit.more', { n: fmtNumber(rows.length - SHOWN) })}</span>}
    </span>
  );
}
const order = (key: string) => (NAMES.indexOf(key) + 1 || 99);

function Plain({ children }: { children: ReactNode }) {
  return <bdi className="line-clamp-1 min-w-0 break-words text-ink-900">{children}</bdi>;
}
