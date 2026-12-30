import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Check, ChevronDown, Copy, ExternalLink, History, UserSearch } from 'lucide-react';
import type { AuditLogEntry, SensitiveAccessEntry } from '@/domain/types';
import { usePermissions } from '@/features/auth/sessionStore';
import { Dialog } from '@/components/ui/Dialog';
import { Button } from '@/components/ui/Button';
import { Prop } from '@/components/ui/Section';
import { fmtDateTime } from '@/lib/format';
import { changesOf, groupOf, targetLink } from './vocabulary';
import { Actor, useWords, type Words } from './shared';

export type Entry = AuditLogEntry | SensitiveAccessEntry;
export const isAction = (e: Entry): e is AuditLogEntry => 'event_type' in e;

/** Everything one record holds, in words first; codes and ids are folded away for support. */
export function AuditDetail({ entry, open, onClose, onFilter }: {
  entry: Entry | null; open: boolean; onClose: () => void;
  /** Narrows the log to this record's item or actor. */
  onFilter: (key: 'tid' | 'actor', id: string) => void;
}) {
  const words = useWords();
  const permissions = usePermissions();
  if (!entry) return null;
  const { t } = words;
  const action = isAction(entry) ? entry : null;
  const code = action?.event_type ?? '';
  const link = targetLink(entry.target_type, entry.target_id, permissions, code);
  const reason = action ? action.metadata.reason : (entry as SensitiveAccessEntry).purpose;
  const reasonText = typeof reason === 'string' && reason ? (action ? words.value(reason) : words.purpose(reason)) : null;

  return (
    <Dialog open={open} onClose={onClose} size="lg"
      title={action ? words.event(code) : t(`audit.fields.${(entry as SensitiveAccessEntry).field}`, { defaultValue: (entry as SensitiveAccessEntry).field })}
      description={action ? t(`audit.groups.${groupOf(code)}`) : t('audit.kinds.access')}
      footer={(entry.target_id || entry.actor_id) ? (
        <div className="flex flex-1 flex-wrap gap-2">
          {entry.target_id && <Button size="sm" onClick={() => onFilter('tid', entry.target_id!)}><History />{t('audit.detail.targetHistory')}</Button>}
          {entry.actor_id && <Button size="sm" onClick={() => onFilter('actor', entry.actor_id!)}><UserSearch />{t('audit.detail.actorHistory')}</Button>}
        </div>
      ) : undefined}>
      <dl className="[&>div:first-child]:border-t-0">
        <Prop label={t('audit.detail.actor')}><Actor words={words} entry={entry} event={code} /></Prop>
        {entry.target_type && (
          <Prop label={t('audit.detail.target')}>
            <span className="inline-flex flex-wrap items-center justify-end gap-x-3 gap-y-1">
              {words.target(entry.target_type)}
              {link && (
                <Link to={link} className="inline-flex items-center gap-1 text-[13px] font-medium text-brand-700 hover:underline">
                  <ExternalLink className="size-3.5" aria-hidden />{t('audit.detail.openTarget')}
                </Link>
              )}
            </span>
          </Prop>
        )}
        <Prop label={t('audit.detail.at')}><span className="num">{fmtDateTime(entry.occurred_at)}</span></Prop>
        {reasonText && (
          <Prop label={t(action ? 'audit.detail.reason' : 'audit.detail.purpose')}><bdi className="whitespace-pre-wrap break-words">{reasonText}</bdi></Prop>
        )}
      </dl>
      {action && <ActionBody key={action.id} words={words} entry={action} />}
      <Technical key={`t:${entry.id}`} words={words} entry={entry} />
    </Dialog>
  );
}

function ActionBody({ words, entry }: { words: Words; entry: AuditLogEntry }) {
  const { t } = words;
  const changes = changesOf(entry);
  const hasBefore = Object.keys(entry.before_values).length > 0;
  const hasAfter = Object.keys(entry.after_values).length > 0;
  const facts = Object.entries(entry.metadata).filter(([k, v]) => k !== 'reason' && v !== null);
  if (!changes.length && !facts.length) {
    return entry.metadata.reason ? null : <p className="border-t border-line py-4 text-[13px] text-ink-500">{t('audit.detail.nothing')}</p>;
  }
  return (
    <>
      {changes.length > 0 && (hasBefore && hasAfter ? (
        <Block title={t('audit.detail.changes')}>
          <div className="overflow-x-auto rounded-[10px] border border-line">
            <table className="w-full table-fixed text-[13px]">
              <thead className="bg-paper text-xs text-ink-500">
                <tr>{(['field', 'before', 'after'] as const).map((c) => <th key={c} scope="col" className="px-3 py-2 text-start font-medium">{t(`audit.detail.${c}`)}</th>)}</tr>
              </thead>
              <tbody className="divide-y divide-line border-t border-line">
                {changes.map((c) => {
                  const diff = words.listDiff(c);
                  return (
                    <tr key={c.key} className="align-top">
                      <th scope="row" className="break-words px-3 py-2.5 text-start font-normal text-ink-600">{words.key(c.key)}</th>
                      {diff ? <td colSpan={2} className="px-3 py-2.5 font-medium text-ink-950">{diff}</td> : (
                        <>
                          <td className="px-3 py-2.5 text-ink-600"><Value>{words.value(c.before, c.key)}</Value></td>
                          <td className="px-3 py-2.5 font-medium text-ink-950"><Value>{words.value(c.after, c.key)}</Value></td>
                        </>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Block>
      ) : (
        <Block title={t(hasAfter ? 'audit.detail.created' : 'audit.detail.deleted')}>
          <Facts words={words} rows={changes.map((c) => [c.key, hasAfter ? c.after : c.before])} />
        </Block>
      ))}
      {facts.length > 0 && <Block title={t('audit.detail.facts')}><Facts words={words} rows={facts} /></Block>}
    </>
  );
}

function Block({ title, children }: { title: string; children: ReactNode }) {
  return <section className="border-t border-line py-4"><h3 className="mb-2.5 text-[13.5px] font-semibold text-ink-950">{title}</h3>{children}</section>;
}

function Value({ children }: { children: string }) {
  return <bdi className="block whitespace-pre-wrap break-words">{children}</bdi>;
}

function Facts({ words, rows }: { words: Words; rows: [string, unknown][] }) {
  return (
    <dl className="grid gap-x-6 gap-y-3 text-[13px] sm:grid-cols-2">
      {rows.map(([k, v]) => (
        <div key={k} className="min-w-0">
          <dt className="text-xs text-ink-500">{words.key(k)}</dt>
          <dd className="mt-0.5 text-ink-950"><Value>{words.value(v, k)}</Value></dd>
        </div>
      ))}
    </dl>
  );
}

function Technical({ words, entry }: { words: Words; entry: Entry }) {
  const { t } = words;
  const rows = ([
    ['code', isAction(entry) ? entry.event_type : null], ['targetId', entry.target_id], ['actorId', entry.actor_id], ['requestId', entry.request_id], ['entryId', entry.id],
  ] as const).filter(([, v]) => v);
  return (
    <details className="group border-t border-line pt-3">
      <summary className="flex cursor-pointer list-none items-center gap-1.5 py-1 text-[13px] font-medium text-ink-700 hover:text-ink-950 [&::-webkit-details-marker]:hidden">
        <ChevronDown className="size-4 text-ink-400 transition-transform group-open:rotate-180" aria-hidden />
        {t('audit.detail.technical')}<span className="font-normal text-ink-500">({t('audit.detail.technicalHint')})</span>
      </summary>
      <dl className="mt-1">
        {rows.map(([k, v]) => {
          const label = t(`audit.detail.${k}`);
          return (
            <div key={k} className="flex flex-wrap items-center justify-between gap-x-4 py-1 text-xs">
              <dt className="text-ink-500">{label}</dt>
              <dd className="flex min-w-0 items-center gap-1"><bdi dir="ltr" className="break-all font-mono text-ink-800">{v}</bdi><CopyButton text={v!} label={label} words={words} /></dd>
            </div>
          );
        })}
      </dl>
    </details>
  );
}

function CopyButton({ text, label, words: { t } }: { text: string; label: string; words: Words }) {
  const [copied, setCopied] = useState(false);
  const name = copied ? t('audit.detail.copied') : t('audit.detail.copy', { label });
  return (
    <button type="button" aria-label={name} title={name}
      className="grid size-7 shrink-0 place-items-center rounded-md text-ink-500 hover:bg-ink-100 hover:text-ink-950"
      onClick={() => {
        void navigator.clipboard?.writeText(text).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); }, () => undefined);
      }}>
      {copied ? <Check className="size-3.5 text-green-700" aria-hidden /> : <Copy className="size-3.5" aria-hidden />}
    </button>
  );
}
