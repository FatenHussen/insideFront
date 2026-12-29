import { useRef, useState, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { ImagePlus, Megaphone, Smartphone } from 'lucide-react';
import { api } from '@/api';
import {
  APP_SCREEN_FIELDS, type AppScreen, type AppScreenCopy, type AppScreenCopyKey, type AppScreenField,
} from '@/api/modules/content';
import { can } from '@/domain/rbac';
import { usePermissions } from '@/features/auth/sessionStore';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Dialog';
import { errorFor, FormError, FormGrid, TextArea, TextInput } from '@/components/ui/Form';
import { GUTTER, Section, SectionHeader } from '@/components/ui/Section';
import { ErrorState, Loading } from '@/components/ui/States';
import { useBlobUrl } from '@/components/domain/ProtectedImage';
import { fmtDateTime } from '@/lib/format';
import { cn } from '@/lib/cn';

const QUERY_KEY = ['app-screens'];

const MAX: Record<AppScreenField, number> = {
  tagline: 200, location: 120, headline: 200, body: 300, primary_cta: 60, secondary_cta: 60, tertiary_cta: 60,
};

const copyKeys = (screen: AppScreen): AppScreenCopyKey[] =>
  APP_SCREEN_FIELDS[screen.key].flatMap((f): AppScreenCopyKey[] => [`${f}_ar`, `${f}_en`]);

/** Splash and welcome screens the app shows before sign-in. */
export function AppScreens({ tabs }: { tabs: ReactNode }) {
  const { t } = useTranslation();
  const q = useQuery({ queryKey: QUERY_KEY, queryFn: api.content.appScreens });

  return (
    <>
      <PageHeader icon={Megaphone} title={t('content.tabs.screens')} subtitle={t('content.screens.subtitle')} tabs={tabs} />
      {q.isPending ? <Loading /> : q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : (
        q.data.map((screen) => <ScreenEditor key={screen.key} screen={screen} />)
      )}
    </>
  );
}

function ScreenEditor({ screen }: { screen: AppScreen }) {
  const { t, i18n } = useTranslation();
  const qc = useQueryClient();
  const canManage = can(usePermissions(), 'content.manage');
  const fileInput = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState<AppScreenCopy>({});
  const keys = copyKeys(screen);
  const value = (k: AppScreenCopyKey) => (k in draft ? draft[k] : screen[k]) ?? '';
  const dirty = keys.some((k) => value(k).trim() !== (screen[k] ?? ''));

  const store = (next: AppScreen) => {
    qc.setQueryData<AppScreen[]>(QUERY_KEY, (rows) => rows?.map((r) => (r.key === next.key ? next : r)));
  };

  const save = useMutation({
    mutationFn: () => {
      const copy: AppScreenCopy = {};
      for (const k of keys) copy[k] = value(k).trim() || null;
      return api.content.updateAppScreen(screen.key, copy);
    },
    onSuccess: (next) => { store(next); setDraft({}); },
  });

  const replace = useMutation({
    mutationFn: (file: File) => api.content.replaceAppScreenImage(screen.key, file),
    onSuccess: (next) => {
      store(next);
      void qc.invalidateQueries({ queryKey: ['blob', 'app-screen', next.key] });
    },
  });

  const image = useBlobUrl(
    ['app-screen', screen.key, screen.updated_at],
    screen.image_url ? () => api.content.appScreenImage(screen.key) : null,
  );

  const lang = i18n.language.startsWith('en') ? 'en' : 'ar';
  const preview = (f: AppScreenField) => value(`${f}_${lang}`) || value(`${f}_ar`);

  return (
    <Section>
      <SectionHeader icon={<Smartphone />} title={t(`content.screens.${screen.key}.title`)}
        description={t(`content.screens.${screen.key}.hint`)}
        aside={screen.updated_at && (
          <span className="num shrink-0 text-xs text-ink-500">{t('ui.updatedAt')}: {fmtDateTime(screen.updated_at)}</span>
        )} />
      <div className={cn('flex flex-col gap-8 pb-8 pt-2 md:flex-row', GUTTER)}>
        <div className="w-56 shrink-0 space-y-3">
          <div dir={lang === 'ar' ? 'rtl' : 'ltr'} className="relative aspect-[9/19] overflow-hidden rounded-[22px] border border-line bg-neutral-900 text-white">
            {image.src && <img src={image.src} alt="" className="absolute inset-0 size-full object-cover" />}
            <div aria-hidden className="absolute inset-0 bg-gradient-to-b from-black/30 via-black/10 to-black/80" />
            {screen.key === 'splash' ? (
              <>
                <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 px-4 text-center">
                  <p dir="ltr" className="text-xl font-bold tracking-wide">INSIDE</p>
                  <p className="mt-1 text-xs font-semibold text-brand-500">{preview('tagline')}</p>
                </div>
                <p className="absolute inset-x-0 bottom-5 px-4 text-center text-[10px] text-white/80">{preview('location')}</p>
              </>
            ) : (
              <>
                <p dir="ltr" className="absolute inset-x-0 top-6 text-center text-sm font-bold tracking-wide">INSIDE</p>
                <div className="absolute inset-x-0 bottom-0 space-y-1.5 p-3 text-center">
                  <p className="text-[15px] font-bold leading-snug">{preview('headline')}</p>
                  <p className="pb-2 text-[10px] text-white/80">{preview('body')}</p>
                  <p className="truncate rounded-full bg-brand-500 py-1.5 text-[10px] font-semibold">{preview('primary_cta')}</p>
                  <p className="truncate rounded-full bg-white/15 py-1.5 text-[10px]">{preview('secondary_cta')}</p>
                  <p className="truncate text-[10px] text-white/80">{preview('tertiary_cta')}</p>
                </div>
              </>
            )}
          </div>
          {!screen.image_url && <p className="text-xs text-ink-500">{t('content.screens.noImage')}</p>}
          {canManage && (
            <>
              <input ref={fileInput} type="file" accept="image/jpeg,image/png,image/webp" className="hidden"
                aria-label={t('content.screens.image')}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (file) replace.mutate(file);
                }} />
              <Button size="sm" className="w-full" loading={replace.isPending} onClick={() => fileInput.current?.click()}>
                <ImagePlus />{screen.image_url ? t('content.screens.replaceImage') : t('content.screens.uploadImage')}
              </Button>
              <p className="text-xs text-ink-500">{t('content.screens.imageHint')}</p>
              <FormError error={replace.error} />
            </>
          )}
        </div>

        <form className="min-w-0 max-w-3xl flex-1 space-y-4" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
          {APP_SCREEN_FIELDS[screen.key].map((f) => (
            <FormGrid key={f}>
              {(['ar', 'en'] as const).map((l) => {
                const k: AppScreenCopyKey = `${f}_${l}`;
                const props = {
                  value: value(k),
                  maxLength: MAX[f],
                  disabled: !canManage,
                  dir: l === 'ar' ? 'rtl' : 'ltr',
                  lang: l,
                  onChange: (e: { target: { value: string } }) => {
                    save.reset();
                    setDraft((d) => ({ ...d, [k]: e.target.value }));
                  },
                };
                return (
                  <Field key={k} label={`${t(`content.screens.fields.${f}`)} (${t(`content.screens.lang.${l}`)})`} error={errorFor(save.error, k)}>
                    {f === 'body' ? <TextArea {...props} /> : <TextInput {...props} />}
                  </Field>
                );
              })}
            </FormGrid>
          ))}
          <FormError error={save.error} except={keys} />
          {canManage && (
            <div className="flex items-center gap-3">
              <Button type="submit" variant="primary" loading={save.isPending} disabled={!dirty}>{t('ui.saveChanges')}</Button>
              {save.isSuccess && <span role="status" className="text-xs text-ink-500">{t('ui.saved')}</span>}
            </div>
          )}
        </form>
      </div>
    </Section>
  );
}
