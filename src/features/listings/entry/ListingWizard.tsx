import { useEffect } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { FileClock, Home, ShieldOff } from 'lucide-react';
import { api } from '@/api';
import { useAction } from '@/features/auth/capabilities';
import { PageHeader } from '@/components/ui/PageHeader';
import { StageTrack } from '@/components/ui/StageTrack';
import { Banner } from '@/components/ui/Section';
import { Empty, ErrorState, Loading } from '@/components/ui/States';
import { STEPS, hasDraft, type Step } from './draft';
import { NewPublisherStep, PublisherStep } from './PublisherStep';
import { DetailsStep } from './DetailsStep';
import { ImagesStep } from './ImagesStep';
import { ReviewStep } from './ReviewStep';

function Steps({ current }: { current: Step }) {
  const { t } = useTranslation();
  return <StageTrack label={t('listingEntry.stepsLabel')} current={current} steps={STEPS.map((key) => ({ key, label: t(`listingEntry.steps.${key}`) }))} />;
}

function Forbidden() {
  const { t } = useTranslation();
  return <Empty message={t('common.forbidden')} icon={<ShieldOff className="size-6" />} className="flex-1" />;
}

/** /listings/new: step 1 creates the draft (§21.10.1), then the wizard continues on its own URL. */
export function NewListing() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  if (!useAction('listings', 'create')) return <Forbidden />;
  return (
    <>
      <PageHeader icon={Home} title={t('listingEntry.title')} subtitle={t('listingEntry.subtitle')} back="/listings" />
      <Steps current="publisher" />
      <NewPublisherStep onCreated={(l) => navigate(`/listings/${l.id}/edit?step=details`, { replace: true })} />
    </>
  );
}

/**
 * /listings/:id/edit?step=…: finish a draft the team entered, or edit it after publishing.
 * The draft lives on the server and the step in the URL, so a closed page resumes where it was.
 */
export function EditListing({ id }: { id: string }) {
  const { t } = useTranslation();
  const allowed = useAction('listings', 'create');
  const [params, setParams] = useSearchParams();
  const q = useQuery({ queryKey: ['listings', id], queryFn: () => api.moderation.listing(id), enabled: allowed });

  const asked = STEPS.find((s) => s === params.get('step')) ?? 'details';
  const listing = q.data;
  // Photos of a published version belong to it: saving the details first opens a draft with its own copies.
  const step: Step = listing && !hasDraft(listing) && (asked === 'images' || asked === 'review') ? 'details' : asked;
  const go = (next: Step) => setParams({ step: next });
  useEffect(() => { window.scrollTo({ top: 0 }); }, [step]);

  if (!allowed) return <Forbidden />;
  const published = !!listing?.published_at;
  const header = (
    <PageHeader icon={Home} back={listing && !published ? '/listings' : `/listings/${id}`}
      title={published ? t('listingEntry.editTitle', { reference: listing.reference }) : t('listingEntry.title')}
      subtitle={published ? t('listingEntry.editSubtitle') : listing?.reference} />
  );
  if (q.isPending) return <>{header}<Loading /></>;
  if (q.isError) return <>{header}<ErrorState error={q.error} onRetry={() => q.refetch()} /></>;
  if (!listing) return <Navigate to="/listings" replace />;
  if (!listing.created_by_staff_id) return <>{header}<Empty message={t('listingEntry.notStaff')} /></>;
  if (listing.archived_at) return <>{header}<Empty message={t('listingEntry.archived')} /></>;
  if (listing.pending_revision_id && !hasDraft(listing)) return <>{header}<Banner tone="amber" icon={<FileClock />}>{t('listingEntry.pending')}</Banner></>;

  return (
    <>
      {header}
      <Steps current={step} />
      {step === 'publisher' && <PublisherStep listing={listing} go={go} />}
      {step === 'details' && <DetailsStep listing={listing} go={go} />}
      {step === 'images' && <ImagesStep listing={listing} go={go} />}
      {step === 'review' && <ReviewStep listing={listing} go={go} />}
    </>
  );
}
