import React, { useCallback, useEffect, useRef, useState } from 'react';
import { PartnerE2ETest } from './PartnerE2ETest';
import { PartnerSimulationBar } from './PartnerSimulationBar';
import { PartnerSimulation, type PartnerSimState } from '../../utils/partnerSimulation';
import { FounderTestSwitch, getFounderTestModeForPage } from '../founder/FounderTestSwitch';
import { FounderSandboxService } from '../../utils/founderSandbox';
import { useAuth } from '../../context/AuthContext';
import { PartnerTierBadge } from '../shared/PartnerTierBadge';
import { PartnerProfileCard, PartnerHero } from '../shared/PartnerProfileCard';
import type { PartnerProfile } from '../../types';
import { AlertCircle, Briefcase, CheckCircle2, Clock, Crown, Loader2, MapPin, Power, Upload, Wallet as WalletIcon, Wrench } from 'lucide-react';
import { PageHeader } from '../Navigation/PageHeader';
import { auth } from '../../config/firebase';
import ServiceChat from '../Services/ServiceChat';
import ChoiceCountdown from '../Services/ChoiceCountdown';
import { MediaUploadService } from '../../services/MediaUploadService';
import { PARTNER_RULES, PARTNER_RULES_TITLE } from '../../shared/partnerChoice';
import { DOSSIER_DOCS, ID_TYPES, LANGUAGES, LEGAL_FORMS, PAYMENT_METHODS, type DossierDocDef } from '../../shared/partnerDossier';
import { PARTNER_CATEGORY_IDS, PARTNER_CATEGORY_LABELS, type PartnerPlan } from '../../shared/partnerPlans';
import { useProLanguage } from '../../context/ProLanguageContext';
import { QuoteForm, QuoteSummary, type QuoteDraft } from '../Services/QuoteUi';
import type { ServiceQuote } from '../../shared/serviceQuote';

const PARTNER_RULES_TITLE_EN = 'AfriSOS Provider Rules';
const PARTNER_RULES_EN: string[] = [
  'Requests reach all nearby, available providers at the same time: whoever accepts first in the app gets it.',
  "A customer can pay to choose you. You then have priority for a few minutes; if you refuse or don't respond, the request opens to everyone and the customer does not get their tokens back.",
  "The customer sees your number as soon as they choose you. Even if you speak on the phone, you must accept the request in the app: without that, there is no tracking, no rating, no AfriSOS protection.",
  'Working with an AfriSOS customer outside the app is forbidden. AfriSOS does not step in if that happens (no help in case of a dispute) and may suspend your account.',
  "A provider who is called but doesn't accept in the app sees their trust score drop.",
  'Never ask for money in advance. Subscriptions give benefits (commission, "Recommended" badge), never reserved customers.',
];

interface PartnerSpaceViewProps {
  onBack: () => void;
  /** Laisse la place au carré de langue posé sur l'entête (Espace Pro séparé). */
  reserveRight?: boolean;
  onOpenWallet?: () => void;
}

interface MyPartner {
  partnerId: string;
  businessName: string;
  displayName: string;
  serviceCategories: string[];
  status: string;
  availability: 'AVAILABLE' | 'BUSY' | 'OFFLINE';
  rating: number;
  reviewCount: number;
  completedJobsCount: number;
  planId: 'BASIC' | 'PRO' | 'PREMIUM';
  planExpiresAt: string | null;
  commissionRate: number;
  maxActiveJobs: number | null;
  badge: string | null;
  dossierTier?: string | null;
}

interface MyApplication {
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  businessName: string;
  rejectionReason: string | null;
  tier?: string | null;
  editableUntil?: string | null;
}


interface JobItem {
  requestId: string;
  category: string;
  urgency: string;
  status: string;
  estimatedPrice: number;
  description: string;
  area?: string;
  distanceKm?: number | null;
  clientPhone?: string | null;
  chosenForMe?: boolean;
  choiceExpiresAt?: string | null;
  address?: string;
  needsQuote?: boolean;
  quote?: ServiceQuote | null;
  commission?: { commissionXof: number; partnerNetXof: number; ratePercent: number } | null;
}

const STATUS_LABELS: Record<string, string> = {
  SEARCHING: 'En recherche',
  MATCHED: 'Attribuée',
  SENT: 'Envoyée',
  ACCEPTED: 'Acceptée',
  EN_ROUTE: 'En route',
  ARRIVED: 'Arrivé sur place',
  IN_PROGRESS: 'En cours',
  COMPLETED: 'Terminée',
  CANCELLED: 'Annulée',
  EXPIRED: 'Expirée',
};
const STATUS_LABELS_EN: Record<string, string> = {
  SEARCHING: 'Searching',
  MATCHED: 'Matched',
  SENT: 'Sent',
  ACCEPTED: 'Accepted',
  EN_ROUTE: 'En route',
  ARRIVED: 'Arrived',
  IN_PROGRESS: 'In progress',
  COMPLETED: 'Completed',
  CANCELLED: 'Cancelled',
  EXPIRED: 'Expired',
};

const COMMISSION_LABELS: Record<string, string> = {
  PENDING_CONFIRMATION: 'en attente de confirmation du client',
  DISPUTED: 'contestée par le client, AfriSOS examine',
  CHARGED: 'prélevée',
  PARTIAL: 'prélevée en partie (solde insuffisant)',
  WAIVED: 'annulée',
  REFUNDED: 'remboursée',
};
const COMMISSION_LABELS_EN: Record<string, string> = {
  PENDING_CONFIRMATION: 'pending client confirmation',
  DISPUTED: 'disputed by the client, AfriSOS is reviewing',
  CHARGED: 'charged',
  PARTIAL: 'partially charged (insufficient balance)',
  WAIVED: 'waived',
  REFUNDED: 'refunded',
};

function apiLangIsEn(): boolean {
  try {
    return window.localStorage.getItem('afrisos_pro_lang') === 'en';
  } catch {
    return false;
  }
}

async function api<T = any>(path: string, init?: { method?: string; body?: any }): Promise<T & { success?: boolean; error?: string }> {
  // Simulation Fondateur : aucun appel serveur, tout reste en mémoire.
  if (PartnerSimulation.isActive()) return PartnerSimulation.handle(path, init) as any;
  const token = await (auth.currentUser as any)?.getIdToken?.();
  if (!token) return { success: false, error: apiLangIsEn() ? 'Please sign in to continue.' : 'Connectez-vous pour continuer.' } as any;
  const res = await fetch(path, {
    method: init?.method || 'GET',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: init?.body ? JSON.stringify(init.body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok && !data.error) data.error = apiLangIsEn() ? 'Server error.' : 'Erreur serveur.';
  return data;
}

const card = 'rounded-2xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-[#181818] light:border-[#D8D0C2] p-4';
const inputCls =
  'w-full px-3 py-2.5 rounded-xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-[#181818] light:border-[#D8D0C2] text-xs text-[#F5F1E6] light:text-[#2D2821] focus:outline-none focus:border-[#D4AF37]';
const goldBtn =
  'py-2.5 px-4 rounded-xl bg-[#D4AF37] hover:bg-[#E6C75A] text-black font-extrabold text-xs active:scale-95 transition-transform disabled:opacity-50 cursor-pointer';
const ghostBtn =
  'py-2 px-3 rounded-xl bg-white/5 light:bg-black/5 border border-[#D4AF37]/30 text-[#D4AF37] font-bold text-[11px] active:scale-95 disabled:opacity-50 cursor-pointer';

export const PartnerSpaceView: React.FC<PartnerSpaceViewProps> = ({ onBack, onOpenWallet, reserveRight }) => {
  const { t, lang } = useProLanguage();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [partner, setPartner] = useState<MyPartner | null>(null);
  const { user: e2eUser, firebaseUser: e2eFirebaseUser } = useAuth();
  const isFounderUser = FounderSandboxService.isFounder(e2eUser, e2eFirebaseUser);
  const [partnerTestMode, setPartnerTestMode] = useState(() => getFounderTestModeForPage('partner'));
  const showE2E = isFounderUser && partnerTestMode;
  const [simState, setSimState] = useState<PartnerSimState | null>(null);
  const [simKey, setSimKey] = useState(0);
  const [application, setApplication] = useState<MyApplication | null>(null);
  const [editInitial, setEditInitial] = useState<Record<string, any> | null>(null);
  const openEdit = async () => {
    const d: any = await api('/api/partner/application');
    if (d.success) setEditInitial(d.application);
    else {
      setError(d.error || t('Le délai de modification est dépassé.', 'The modification deadline has passed.'));
      setLoading(true);
      loadMe();
    }
  };
  const [plans, setPlans] = useState<PartnerPlan[]>([]);
  const [periodDays, setPeriodDays] = useState(30);
  const [showForm, setShowForm] = useState(false);
  const [tab, setTab] = useState<'jobs' | 'stats' | 'profile' | 'plan'>('jobs');

  const loadMe = useCallback(async () => {
    const d: any = await api('/api/partner/me');
    if (d.success) {
      setPartner(d.partner || null);
      setApplication(d.application || null);
      setPlans(d.plans || []);
      setPeriodDays(d.periodDays || 30);
      setError(null);
      setSimState(PartnerSimulation.getState());
    } else {
      setError(d.error || t('Impossible de charger votre espace.', 'Unable to load your space.'));
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    loadMe();
  }, [loadMe]);

  const changeSim = (next: PartnerSimState | null) => {
    PartnerSimulation.set(next);
    setSimState(next);
    setShowForm(false);
    setEditInitial(null);
    setTab('jobs');
    setSimKey(k => k + 1);
    setLoading(true);
    loadMe();
  };

  // La simulation ne doit jamais survivre à la page ni au mode test.
  useEffect(() => () => PartnerSimulation.set(null), []);
  useEffect(() => {
    if (!showE2E && PartnerSimulation.isActive()) changeSim(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showE2E]);

  const title = partner ? t('Mon espace prestataire', 'My provider space') : t('Devenir prestataire', 'Become a provider');
  const subtitle = partner ? partner.displayName || partner.businessName : t('Proposez vos services aux citoyens', 'Offer your services to citizens');

  return (
    <div className={`${reserveRight ? 'min-h-full' : 'h-full overflow-hidden'} flex flex-col bg-[#050505] text-[#F5F1E6] light:bg-[#FFFFFF] light:text-[#2D2821]`} data-testid="partner-space-root">
      <PageHeader
        title={title}
        subtitle={subtitle}
        icon={Briefcase}
        onBack={onBack}
        keepBackOnDesktop
        className="mx-0 mt-0 rounded-none mb-0"
        rightAction={isFounderUser || reserveRight ? <div className="flex items-center gap-2">{isFounderUser && <span data-testid="partner-sandbox-switch"><FounderTestSwitch page="partner" isActive={partnerTestMode} onToggle={setPartnerTestMode} /></span>}{reserveRight && <span className="w-11 shrink-0" aria-hidden="true" />}</div> : undefined}
      />
      <div className={`${reserveRight ? '' : 'flex-1 overflow-y-auto '}p-4 space-y-4 max-w-2xl w-full mx-auto afrisos-keyboard-scroll-pad`}>
        {showE2E && <PartnerSimulationBar state={simState} onSetState={changeSim} />}
        {showE2E && <PartnerE2ETest />}
        {loading && (
          <div className="flex justify-center py-10">
            <Loader2 className="w-6 h-6 animate-spin text-[#D4AF37]" />
          </div>
        )}
        {!loading && error && (
          <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-400 flex gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {!loading && !error && partner && partner.status === 'ACTIVE' && (
          <>
            <PartnerHeaderCard key={`h${simKey}`} partner={partner} onChanged={loadMe} />
            <PartnerSummary key={`m${simKey}-${partner.completedJobsCount}`} onOpenProfile={() => setTab('profile')} />
            <PartnerTour key={`t${simKey}`} partnerId={partner.partnerId} simulated={simState !== null} simShow={simState === 3} onGoTab={setTab} />
            <div className="grid grid-cols-4 gap-1 p-1 rounded-2xl bg-white/5 light:bg-black/5">
              {(['jobs', 'stats', 'profile', 'plan'] as const).map(id => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setTab(id)}
                  className={`py-2 rounded-xl text-[11px] font-extrabold cursor-pointer ${tab === id ? 'bg-[#D4AF37] text-black' : 'text-[#B8B3A5] light:text-[#756F66]'}`}
                >
                  {id === 'jobs' ? t('Demandes', 'Requests') : id === 'stats' ? t('Chiffres', 'Stats') : id === 'profile' ? t('Portfolio', 'Portfolio') : t('Mon offre', 'My plan')}
                </button>
              ))}
            </div>
            {tab === 'jobs' ? (
              <JobsTab key={`j${simKey}`} partner={partner} onChanged={loadMe} />
            ) : tab === 'stats' ? (
              <StatsTab key={`s${simKey}`} />
            ) : tab === 'profile' ? (
              <ProfileTab key={`f${simKey}`} partner={partner} />
            ) : (
              <PlanTab key={`p${simKey}`} partner={partner} plans={plans} periodDays={periodDays} onChanged={loadMe} onOpenWallet={onOpenWallet} />
            )}
            {reserveRight && tab !== 'plan' && (
              <div className={`${card} space-y-2 border-[#D4AF37]/40`} data-testid="partner-offers-card">
                <p className="text-sm font-black">Plus de demandes ? Découvrez les offres prestataire</p>
                <p className="text-[11px] text-[#B8B3A5] light:text-[#756F66]">L'offre Essentiel est gratuite. Pro et Premium baissent la commission, permettent plus d'interventions en même temps et vous mettent en avant.</p>
                <button type="button" data-testid="partner-offers-btn" onClick={() => { setTab('plan'); window.scrollTo?.(0, 0); document.querySelector('[data-testid="partner-space-root"]')?.scrollIntoView?.({ block: 'start' }); }} className={`${goldBtn} w-full min-h-[44px]`}>Voir les offres prestataire</button>
              </div>
            )}
          </>
        )}

        {!loading && !error && partner && partner.status !== 'ACTIVE' && (
          <div className={card}>
            <p className="text-xs">{t(`Votre fiche prestataire est actuellement « ${partner.status} ». Contactez le support AfriSOS pour en savoir plus.`, `Your provider profile is currently "${partner.status}". Contact AfriSOS support for more information.`)}</p>
          </div>
        )}

        {!loading && !error && !partner && application?.status === 'PENDING' && !editInitial && (
          <div className={`${card} text-center space-y-2`}>
            <Clock className="w-8 h-8 mx-auto text-[#D4AF37]" />
            <h3 className="text-sm font-black">{t("Candidature en cours d'examen", 'Application under review')}</h3>
            <p className="text-xs text-[#B8B3A5] light:text-[#756F66]">
              {t("L'équipe AfriSOS vérifie vos documents. Vous verrez votre espace ici dès que votre fiche sera validée.", 'The AfriSOS team is verifying your documents. You will see your space here as soon as your profile is validated.')}
            </p>
            {application?.tier && application.tier !== 'INCOMPLETE' && (
              <div className="flex justify-center"><PartnerTierBadge tier={application.tier} /></div>
            )}
            {application?.editableUntil && (
              <>
                <p className="text-[11px] text-[#B8B3A5] light:text-[#756F66]">
                  {t(
                    `Vous pouvez encore compléter ou corriger votre dossier jusqu'à ${new Date(application.editableUntil).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}. Passé ce délai, il sera verrouillé pour l'examen.`,
                    `You can still complete or correct your application until ${new Date(application.editableUntil).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}. After this deadline, it will be locked for review.`
                  )}
                </p>
                <button type="button" data-testid="partner-edit-application" onClick={openEdit} className={goldBtn}>{t('Modifier mon dossier', 'Edit my application')}</button>
              </>
            )}
          </div>
        )}

        {!loading && !error && !partner && application?.status === 'PENDING' && editInitial && (
          <ApplyForm
            initial={editInitial}
            onDone={() => {
              setEditInitial(null);
              setLoading(true);
              loadMe();
            }}
          />
        )}

        {!loading && !error && !partner && application?.status !== 'PENDING' && !showForm && (
          <Intro
            plans={plans}
            periodDays={periodDays}
            rejection={application?.status === 'REJECTED' ? application.rejectionReason || t('Votre dernière candidature n\'a pas été retenue.', 'Your last application was not accepted.') : null}
            onStart={() => setShowForm(true)}
          />
        )}

        {!loading && !error && !partner && application?.status !== 'PENDING' && showForm && (
          <ApplyForm
            onDone={() => {
              setShowForm(false);
              setLoading(true);
              loadMe();
            }}
          />
        )}
      </div>
    </div>
  );
};

// ---------------------------------------------------------------------------

const Intro: React.FC<{ plans: PartnerPlan[]; periodDays: number; rejection: string | null; onStart: () => void }> = ({ plans, periodDays, rejection, onStart }) => {
  const { t } = useProLanguage();
  return (
  <div className="space-y-4">
    {rejection && (
      <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-300">
        <b>{t('Candidature précédente refusée :', 'Previous application declined:')}</b> {rejection}
        <br />
        {t('Vous pouvez corriger et redéposer une candidature.', 'You can correct and resubmit an application.')}
      </div>
    )}
    <div className={card}>
      <h3 className="text-sm font-black mb-1">{t('Recevez des clients près de chez vous', 'Get customers near you')}</h3>
      <p className="text-xs text-[#B8B3A5] light:text-[#756F66]">
        {t(
          'Dépanneur, mécanicien, serrurier, chauffeur… Déposez votre candidature avec vos documents. Une fois validée par AfriSOS, vous accédez à votre tableau de bord : demandes de clients, disponibilité, statistiques et offres.',
          'Tow truck driver, mechanic, locksmith, driver… Submit your application with your documents. Once validated by AfriSOS, you get access to your dashboard: customer requests, availability, statistics and plans.'
        )}
      </p>
    </div>
    {plans.length > 0 && (
      <div className="space-y-2">
        <span className="text-[10px] font-mono uppercase text-[#B8B3A5] light:text-[#756F66]">{t('Offres prestataires', 'Provider plans')}</span>
        {plans.map(p => (
          <div key={p.id} className={card}>
            <div className="flex items-center justify-between">
              <span className="text-xs font-black">{p.name}</span>
              <span className="text-xs font-black text-[#D4AF37]">{p.priceXof === 0 ? t('Gratuit', 'Free') : `${p.priceXof.toLocaleString()} FCFA / ${periodDays} ${t('j', 'd')}`}</span>
            </div>
            <p className="text-[11px] mt-1 text-[#B8B3A5] light:text-[#756F66]">{t('Commission AfriSOS', 'AfriSOS Commission')} : {p.commissionRate} % {t('par intervention terminée', 'per completed job')}</p>
          </div>
        ))}
      </div>
    )}
    <button type="button" onClick={onStart} className={`${goldBtn} w-full`}>
      {t('Déposer ma candidature', 'Submit my application')}
    </button>
  </div>
  );
};

// ---------------------------------------------------------------------------

const sectionTitle = 'text-[10px] font-mono uppercase tracking-wider text-[#D4AF37] pt-2';
const labelCls = 'text-[10px] font-mono uppercase text-[#B8B3A5] light:text-[#756F66]';

const ApplyForm: React.FC<{ onDone: () => void; initial?: Record<string, any> | null }> = ({ onDone, initial }) => {
  const { t, lang } = useProLanguage();
  const ini = initial || {};
  const [f, setF] = useState<Record<string, any>>({
    providerType: 'INDIVIDUAL',
    legalForm: 'INFORMEL',
    hasRccm: false,
    nationality: 'Ivoirienne',
    idType: 'CNI',
    city: 'Abidjan',
    locationType: 'FIXED',
    radiusKm: '10',
    teamSize: '1',
    experienceYears: '1',
    ...Object.fromEntries(Object.entries(ini).filter(([k, v]) => v !== null && v !== undefined && typeof v !== 'object').map(([k, v]) => [k, typeof v === 'number' ? String(v) : v])),
  });
  const [categories, setCategories] = useState<string[]>(Array.isArray(ini.categories) ? ini.categories : []);
  const [languages, setLanguages] = useState<string[]>(Array.isArray(ini.languages) ? ini.languages : ['Français']);
  const [payments, setPayments] = useState<string[]>(Array.isArray(ini.payments) ? ini.payments : ['CASH']);
  const [refs, setRefs] = useState<Array<{ name: string; phone: string; relation: string }>>(
    Array.isArray(ini.references) && ini.references.length ? ini.references : [{ name: '', phone: '', relation: '' }]
  );
  const [docs, setDocs] = useState<Record<string, string>>(ini.docs && typeof ini.docs === 'object' ? ini.docs : {});
  const [gps, setGps] = useState<{ lat: number; lng: number; accuracy: number } | null>(
    typeof ini.lat === 'number' && typeof ini.lng === 'number' ? { lat: ini.lat, lng: ini.lng, accuracy: Number(ini.gpsAccuracy) || 0 } : null
  );
  const [gpsBusy, setGpsBusy] = useState(false);
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [uploading, setUploading] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const set = (k: string, v: any) => setF(p => ({ ...p, [k]: v }));
  const inp = (k: string, placeholder: string, extra: Record<string, any> = {}) => (
    <input className={inputCls} placeholder={placeholder} value={f[k] || ''} onChange={e => set(k, e.target.value)} {...extra} />
  );
  const toggle = (list: string[], setList: (v: string[]) => void, id: string, max = 8) =>
    setList(list.includes(id) ? list.filter(x => x !== id) : list.length >= max ? list : [...list, id]);

  const upload = async (file: File | undefined, docId: string, label: string) => {
    if (!file) return;
    setErr(null);
    setUploading(label);
    try {
      const r = PartnerSimulation.isActive()
        ? { success: true, objectKey: `simulation/${docId}`, error: undefined }
        : await MediaUploadService.uploadFile(file, 'partners/applications');
      if (r.success && r.objectKey) setDocs(p => ({ ...p, [docId]: r.objectKey as string }));
      else setErr(r.error || t(`Échec de l'envoi : ${label}`, `Upload failed: ${label}`));
    } catch (e: any) {
      setErr(e?.message || t(`Échec de l'envoi : ${label}`, `Upload failed: ${label}`));
    } finally {
      setUploading(null);
    }
  };

  const getGps = () => {
    setErr(null);
    if (!('geolocation' in navigator)) {
      setErr(t("Votre téléphone ne permet pas la localisation. Indiquez l'adresse à la place.", 'Your phone does not support location. Enter the address instead.'));
      return;
    }
    setGpsBusy(true);
    navigator.geolocation.getCurrentPosition(
      pos => {
        setGps({ lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: pos.coords.accuracy });
        setGpsBusy(false);
      },
      () => {
        setGpsBusy(false);
        setErr(t('Position non récupérée : autorisez la localisation, ou indiquez l\'adresse à la place.', 'Position not retrieved: allow location access, or enter the address instead.'));
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
  };

  const hasRccm = f.hasRccm === true;
  const fixed = f.locationType !== 'MOBILE';
  const docDefs = DOSSIER_DOCS.filter(d => {
    if (d.when === 'RCCM') return hasRccm;
    if (d.when === 'COMPANY') return f.providerType === 'COMPANY';
    if (d.when === 'FIXED') return fixed;
    return true;
  });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    if (!docs.id_front || !docs.selfie) {
      setErr(t("Ajoutez votre pièce d'identité (recto) et un selfie avec la pièce.", 'Add your ID document (front) and a selfie with the ID.'));
      return;
    }
    setSubmitting(true);
    const d: any = await api('/api/partner/apply', {
      method: 'POST',
      body: {
        ...f,
        businessName: f.businessName,
        categories,
        languages,
        payments,
        references: refs,
        docs,
        lat: gps?.lat ?? null,
        lng: gps?.lng ?? null,
        gpsAccuracy: gps?.accuracy ?? null,
        experienceYears: Number(f.experienceYears) || 0,
        radiusKm: Number(f.radiusKm) || 0,
        teamSize: Number(f.teamSize) || 1,
        acceptTerms,
      },
    });
    setSubmitting(false);
    if (d.success) onDone();
    else setErr(d.error || t("Impossible d'envoyer la candidature.", 'Unable to send the application.'));
  };

  const fileRow = (def: DossierDocDef) => (
    <label key={def.id} className="flex items-center justify-between gap-2 p-3 rounded-xl border border-dashed border-[#D4AF37]/40 cursor-pointer text-xs">
      <span className="min-w-0">
        <span className="flex items-center gap-2 font-bold">
          <Upload className="w-4 h-4 text-[#D4AF37] shrink-0" />
          {def.label}
          {def.required ? ' *' : ''}
        </span>
        <span className="block text-[10px] text-[#B8B3A5] light:text-[#756F66] mt-0.5">{def.hint}</span>
      </span>
      <span className="text-[10px] shrink-0">{uploading === def.label ? t('Envoi…', 'Sending…') : docs[def.id] ? t('✅ Ajouté', '✅ Added') : t('Choisir', 'Choose')}</span>
      <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={e => upload(e.target.files?.[0], def.id, def.label)} />
    </label>
  );

  const chip = (active: boolean) =>
    `px-2.5 py-1.5 rounded-lg text-[11px] font-bold border cursor-pointer ${active ? 'bg-[#D4AF37] text-black border-[#D4AF37]' : 'border-[#181818] light:border-[#D8D0C2]'}`;

  return (
    <form onSubmit={submit} className="space-y-3" data-testid="partner-apply-form">
      {err && (
        <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-400 flex gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{err}</span>
        </div>
      )}

      <div className="p-3 rounded-xl bg-[#D4AF37]/10 border border-[#D4AF37]/30 text-[11px]">
        <b>{t('Rapide :', 'Quick:')}</b> {t(
          'seuls les champs marqués * sont obligatoires (nom, services, identité, téléphone, adresse, pièce + selfie). Tout le reste est facultatif : plus vous en remplissez, plus votre dossier est classé haut (Bronze, Argent, Or). Vous pouvez compléter plus tard.',
          'only fields marked * are mandatory (name, services, identity, phone, address, ID + selfie). Everything else is optional: the more you fill in, the higher your application is ranked (Bronze, Silver, Gold). You can complete it later.'
        )}
      </div>
      <p className={sectionTitle}>{t('1 · Votre activité', '1 · Your business')}</p>
      <div className="flex gap-1.5">
        <button type="button" className={chip(f.providerType === 'INDIVIDUAL')} onClick={() => set('providerType', 'INDIVIDUAL')}>{t('Je suis indépendant', 'I am independent')}</button>
        <button type="button" className={chip(f.providerType === 'COMPANY')} onClick={() => set('providerType', 'COMPANY')}>{t('Je représente une entreprise', 'I represent a business')}</button>
      </div>
      {inp('businessName', t('Nom de votre activité / enseigne *', 'Name of your business / brand *'), { maxLength: 80, required: true })}
      {inp('displayName', t('Nom affiché aux clients (facultatif)', 'Name shown to customers (optional)'), { maxLength: 80 })}
      <select className={inputCls} value={f.legalForm} onChange={e => set('legalForm', e.target.value)}>
        {LEGAL_FORMS.map(l => (
          <option key={l.id} value={l.id}>{l.label}</option>
        ))}
      </select>
      <div>
        <span className={labelCls}>{t('Vos services * (6 maximum)', 'Your services * (6 maximum)')}</span>
        <div className="flex flex-wrap gap-1.5 mt-1.5">
          {PARTNER_CATEGORY_IDS.map(id => (
            <button key={id} type="button" onClick={() => toggle(categories, setCategories, id, 6)} className={chip(categories.includes(id))}>
              {PARTNER_CATEGORY_LABELS[id]}
            </button>
          ))}
        </div>
      </div>
      <textarea className={`${inputCls} resize-none`} rows={4} placeholder={t('Décrivez vos services (20 caractères minimum) *', 'Describe your services (20 characters minimum) *')} value={f.description || ''} onChange={e => set('description', e.target.value)} maxLength={600} required />
      <div className="grid grid-cols-2 gap-2">
        {inp('experienceYears', t("Années d'expérience", 'Years of experience'), { inputMode: 'numeric', onChange: (e: any) => set('experienceYears', e.target.value.replace(/\D/g, '').slice(0, 2)) })}
        {inp('teamSize', t("Taille de l'équipe", 'Team size'), { inputMode: 'numeric', onChange: (e: any) => set('teamSize', e.target.value.replace(/\D/g, '').slice(0, 3)) })}
      </div>
      <textarea className={`${inputCls} resize-none`} rows={2} placeholder={t('Matériel / équipement (outils, véhicule, machines…)', 'Equipment / tools (tools, vehicle, machines…)')} value={f.equipment || ''} onChange={e => set('equipment', e.target.value)} maxLength={300} />
      <textarea className={`${inputCls} resize-none`} rows={2} placeholder={t('Tarifs indicatifs (ex. déplacement 3 000 F, main d\'œuvre dès 5 000 F)', 'Indicative rates (e.g. travel 3,000 F, labor from 5,000 F)')} value={f.priceInfo || ''} onChange={e => set('priceInfo', e.target.value)} maxLength={300} />
      {inp('certifications', t('Diplômes, formations, agréments (facultatif)', 'Diplomas, training, certifications (optional)'), { maxLength: 300 })}

      <p className={sectionTitle}>{t('2 · Identité du responsable', '2 · Identity of the representative')}</p>
      {inp('fullName', t("Nom complet (comme sur la pièce) *", 'Full name (as shown on the ID) *'), { maxLength: 100, required: true })}
      <div className="grid grid-cols-2 gap-2">
        <div>
          <span className={labelCls}>{t('Date de naissance', 'Date of birth')}</span>
          <input type="date" className={inputCls} value={f.birthDate || ''} onChange={e => set('birthDate', e.target.value)} />
        </div>
        {inp('nationality', t('Nationalité', 'Nationality'), { maxLength: 40 })}
      </div>
      <select className={inputCls} value={f.idType} onChange={e => set('idType', e.target.value)}>
        {ID_TYPES.map(idT => (
          <option key={idT.id} value={idT.id}>{idT.label}</option>
        ))}
      </select>
      <div className="grid grid-cols-2 gap-2">
        {inp('idNumber', t('N° de la pièce *', 'ID number *'), { maxLength: 40, required: true })}
        <div>
          <span className={labelCls}>{t("Date d'expiration", 'Expiry date')}</span>
          <input type="date" className={inputCls} value={f.idExpiry || ''} onChange={e => set('idExpiry', e.target.value)} />
        </div>
      </div>
      {inp('homeAddress', t('Adresse du domicile (commune, quartier, rue)', 'Home address (commune, neighborhood, street)'), { maxLength: 160 })}

      <p className={sectionTitle}>{t('3 · Statut légal (RCCM, impôts)', '3 · Legal status (RCCM, taxes)')}</p>
      <label className="flex items-start gap-2 text-[11px]">
        <input type="checkbox" checked={hasRccm} onChange={e => set('hasRccm', e.target.checked)} className="mt-0.5" />
        <span>{t("J'ai un RCCM (registre du commerce). Sinon, laissez décoché : « pas encore de RCCM » est accepté, mais votre dossier sera classé plus bas.", 'I have an RCCM (business registry). Otherwise, leave unchecked: "no RCCM yet" is accepted, but your application will be ranked lower.')}</span>
      </label>
      {hasRccm && (
        <>
          {inp('rccmNumber', t('N° RCCM (ex. CI-ABJ-2023-B-12345)', 'RCCM number (e.g. CI-ABJ-2023-B-12345)'), { maxLength: 40 })}
          <div>
            <span className={labelCls}>{t("Date d'immatriculation", 'Registration date')}</span>
            <input type="date" className={inputCls} value={f.rccmDate || ''} onChange={e => set('rccmDate', e.target.value)} />
          </div>
          {inp('nccNumber', t('N° de compte contribuable (NCC) / DFE', 'Tax account number (NCC) / DFE'), { maxLength: 30 })}
        </>
      )}

      <p className={sectionTitle}>{t('4 · Contacts', '4 · Contacts')}</p>
      {inp('phone', t('Téléphone principal (ex. 07 00 00 00 00) *', 'Main phone number (e.g. 07 00 00 00 00) *'), { inputMode: 'tel', required: true })}
      <div className="grid grid-cols-2 gap-2">
        {inp('whatsapp', t('WhatsApp (si différent)', 'WhatsApp (if different)'), { inputMode: 'tel' })}
        {inp('proEmail', t('E-mail professionnel', 'Business email'), { type: 'email', maxLength: 100 })}
      </div>
      <div className="grid grid-cols-2 gap-2">
        {inp('emergencyName', t('Personne à prévenir', 'Emergency contact'), { maxLength: 80 })}
        {inp('emergencyPhone', t('Son téléphone', 'Their phone number'), { inputMode: 'tel' })}
      </div>
      {inp('social', t('Page Facebook / TikTok / site (facultatif)', 'Facebook / TikTok page / website (optional)'), { maxLength: 160 })}

      <p className={sectionTitle}>{t('5 · Localisation du service', '5 · Service location')}</p>
      <div className="flex flex-wrap gap-1.5">
        <button type="button" className={chip(f.locationType === 'FIXED')} onClick={() => set('locationType', 'FIXED')}>{t('Lieu fixe (atelier, boutique)', 'Fixed location (workshop, shop)')}</button>
        <button type="button" className={chip(f.locationType === 'MOBILE')} onClick={() => set('locationType', 'MOBILE')}>{t('Je me déplace', 'I travel')}</button>
        <button type="button" className={chip(f.locationType === 'BOTH')} onClick={() => set('locationType', 'BOTH')}>{t('Les deux', 'Both')}</button>
      </div>
      <div className="grid grid-cols-2 gap-2">
        {inp('city', t('Ville *', 'City *'), { maxLength: 60, required: true })}
        {inp('commune', t('Commune (ex. Yopougon) *', 'District (e.g. Yopougon) *'), { maxLength: 60 })}
      </div>
      {inp('zone', t('Quartier / zone principale', 'Main neighborhood / area'), { maxLength: 60 })}
      {inp('address', fixed ? t("Adresse exacte de l'atelier / boutique *", 'Exact address of the workshop / shop *') : t('Point de départ habituel', 'Usual starting point'), { maxLength: 200 })}
      {inp('landmark', t('Point de repère (ex. en face de la pharmacie…)', 'Landmark (e.g. across from the pharmacy…)'), { maxLength: 160 })}
      <button type="button" onClick={getGps} disabled={gpsBusy} className={`${ghostBtn} w-full flex items-center justify-center gap-1.5`}>
        <MapPin className="w-3.5 h-3.5" />
        {gpsBusy ? t('Recherche de la position…', 'Finding your position…') : gps ? t(`Position enregistrée (±${Math.round(gps.accuracy)} m) — actualiser`, `Position saved (±${Math.round(gps.accuracy)} m) — refresh`) : t('Enregistrer ma position GPS (je suis sur place)', 'Save my GPS position (I am on site)')}
      </button>
      <p className="text-[10px] text-[#B8B3A5] light:text-[#756F66]">{t("Faites ce geste depuis votre lieu de service pour une position fiable. Elle n'est vue que par l'équipe AfriSOS.", 'Do this from your service location for an accurate position. It is only seen by the AfriSOS team.')}</p>
      <div className="grid grid-cols-2 gap-2">
        {inp('radiusKm', t('Rayon d\'intervention (km)', 'Service radius (km)'), { inputMode: 'numeric', onChange: (e: any) => set('radiusKm', e.target.value.replace(/\D/g, '').slice(0, 3)) })}
        {inp('hours', t('Horaires (ex. 7h–19h)', 'Hours (e.g. 7am–7pm)'), { maxLength: 120 })}
      </div>
      <label className="flex items-center gap-2 text-[11px]">
        <input type="checkbox" checked={f.available247 === true} onChange={e => set('available247', e.target.checked)} />
        {t('Disponible 24h/24 (urgences)', 'Available 24/7 (emergencies)')}
      </label>
      <div>
        <span className={labelCls}>{t('Langues parlées', 'Languages spoken')}</span>
        <div className="flex flex-wrap gap-1.5 mt-1.5">
          {LANGUAGES.map(l => (
            <button key={l} type="button" onClick={() => toggle(languages, setLanguages, l)} className={chip(languages.includes(l))}>{l}</button>
          ))}
        </div>
      </div>
      <div>
        <span className={labelCls}>{t('Moyens de paiement acceptés', 'Accepted payment methods')}</span>
        <div className="flex flex-wrap gap-1.5 mt-1.5">
          {PAYMENT_METHODS.map(p => (
            <button key={p.id} type="button" onClick={() => toggle(payments, setPayments, p.id)} className={chip(payments.includes(p.id))}>{p.label}</button>
          ))}
        </div>
      </div>

      <p className={sectionTitle}>{t('6 · Références', '6 · References')}</p>
      {refs.map((r, i) => (
        <div key={i} className="grid grid-cols-3 gap-2">
          <input className={inputCls} placeholder={t('Nom', 'Name')} value={r.name} onChange={e => setRefs(p => p.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} maxLength={80} />
          <input className={inputCls} placeholder={t('Téléphone', 'Phone')} value={r.phone} onChange={e => setRefs(p => p.map((x, j) => (j === i ? { ...x, phone: e.target.value } : x)))} inputMode="tel" />
          <input className={inputCls} placeholder={t('Lien (client…)', 'Relation (client…)')} value={r.relation} onChange={e => setRefs(p => p.map((x, j) => (j === i ? { ...x, relation: e.target.value } : x)))} maxLength={40} />
        </div>
      ))}
      {refs.length < 2 && (
        <button type="button" className={ghostBtn} onClick={() => setRefs(p => [...p, { name: '', phone: '', relation: '' }])}>{t('+ Ajouter une 2e référence', '+ Add a 2nd reference')}</button>
      )}

      <p className={sectionTitle}>{t('7 · Documents (photos nettes)', '7 · Documents (clear photos)')}</p>
      <div className="space-y-2">{docDefs.map(fileRow)}</div>
      <p className="text-[10px] text-[#B8B3A5] light:text-[#756F66]">
        {t(
          "Plus votre dossier est complet, plus votre classement est haut (Bronze, Argent, Or) et plus les clients vous font confiance. Vos documents restent privés : seule l'équipe AfriSOS peut les consulter.",
          'The more complete your application, the higher your ranking (Bronze, Silver, Gold) and the more customers trust you. Your documents remain private: only the AfriSOS team can view them.'
        )}
      </p>
      <div data-testid="partner-rules" className="rounded-xl border border-[#D4AF37]/30 bg-[#D4AF37]/5 p-3 space-y-1.5">
        <p className="text-[11px] font-extrabold text-[#D4AF37]">{lang === 'en' ? PARTNER_RULES_TITLE_EN : PARTNER_RULES_TITLE}</p>
        <ol className="list-decimal pl-4 space-y-1 text-[10px] leading-snug">
          {(lang === 'en' ? PARTNER_RULES_EN : PARTNER_RULES).map((r, i) => <li key={i}>{r}</li>)}
        </ol>
      </div>
      <label className="flex items-start gap-2 text-[11px]">
        <input type="checkbox" checked={acceptTerms} onChange={e => setAcceptTerms(e.target.checked)} className="mt-0.5" />
        <span>{t(
          "J'ai lu les règles ci-dessus et je les accepte. J'atteste que ces informations sont exactes, j'accepte qu'AfriSOS vérifie mon dossier (y compris auprès des registres officiels) et la commission sur chaque intervention terminée.",
          'I have read the rules above and accept them. I certify that this information is accurate, I agree that AfriSOS may verify my application (including with official registries) and the commission on each completed job.'
        )}</span>
      </label>
      <button type="submit" disabled={submitting || !!uploading || !acceptTerms || categories.length === 0} className={`${goldBtn} w-full`}>
        {submitting ? t('Envoi…', 'Sending…') : t('Envoyer ma candidature', 'Send my application')}
      </button>
    </form>
  );
};

// ---------------------------------------------------------------------------

const PartnerHeaderCard: React.FC<{ partner: MyPartner; onChanged: () => void }> = ({ partner, onChanged }) => {
  const { t } = useProLanguage();
  const [busy, setBusy] = useState(false);
  const setAvailability = async (availability: string) => {
    setBusy(true);
    await api('/api/partner/availability', { method: 'POST', body: { availability } });
    await onChanged();
    setBusy(false);
  };
  const online = partner.availability === 'AVAILABLE';
  return (
    <div className={`${card} space-y-3`}>
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-sm font-black truncate">{partner.displayName || partner.businessName}</h3>
          <p className="text-[11px] text-[#B8B3A5] light:text-[#756F66]">
            {t(`${partner.completedJobsCount} intervention(s) · note ${partner.rating ? partner.rating.toFixed(1) : '—'} (${partner.reviewCount})`, `${partner.completedJobsCount} job(s) · rating ${partner.rating ? partner.rating.toFixed(1) : '—'} (${partner.reviewCount})`)}
          </p>
        </div>
        {partner.badge && (
          <span className="flex items-center gap-1 px-2 py-1 rounded-lg bg-[#D4AF37] text-black text-[10px] font-extrabold">
            <Crown className="w-3 h-3" />
            {partner.badge}
          </span>
        )}
      </div>
      <div className="flex gap-2">
        <button type="button" disabled={busy} onClick={() => setAvailability(online ? 'OFFLINE' : 'AVAILABLE')} className={`${online ? goldBtn : ghostBtn} flex-1 flex items-center justify-center gap-1.5`}>
          <Power className="w-3.5 h-3.5" />
          {online ? t('Disponible (appuyer pour se mettre hors ligne)', 'Available (tap to go offline)') : t('Hors ligne (appuyer pour se rendre disponible)', 'Offline (tap to become available)')}
        </button>
        {online && (
          <button type="button" disabled={busy} onClick={() => setAvailability('BUSY')} className={ghostBtn}>
            {t('Occupé', 'Busy')}
          </button>
        )}
      </div>
    </div>
  );
};

// ---------------------------------------------------------------------------

const JobsTab: React.FC<{ partner: MyPartner; onChanged: () => void }> = ({ partner, onChanged }) => {
  const { t } = useProLanguage();
  const [open, setOpen] = useState<JobItem[]>([]);
  const [mine, setMine] = useState<JobItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [chatId, setChatId] = useState<string | null>(null);
  const alive = useRef(true);

  const load = useCallback(async () => {
    const d: any = await api('/api/partner/requests');
    if (!alive.current) return;
    if (d.success) {
      setOpen(d.open || []);
      setMine(d.mine || []);
    } else {
      setMsg(d.error || t('Impossible de charger les demandes.', 'Unable to load requests.'));
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    alive.current = true;
    load();
    const t = setInterval(load, 20000);
    return () => {
      alive.current = false;
      clearInterval(t);
    };
  }, [load]);

  // Fiche de devis ouverte (acceptation avec devis, ou devis proposé pendant l'intervention)
  const [quoteFor, setQuoteFor] = useState<{ id: string; mode: 'accept' | 'propose' } | null>(null);
  const [quoteErr, setQuoteErr] = useState<string | null>(null);

  const submitQuote = async (q: QuoteDraft) => {
    if (!quoteFor) return;
    setBusyId(quoteFor.id);
    setQuoteErr(null);
    const d: any = quoteFor.mode === 'accept'
      ? await api('/api/partner/requests/action', { method: 'POST', body: { requestId: quoteFor.id, action: 'ACCEPT', quote: q } })
      : await api('/api/partner/requests/quote', { method: 'POST', body: { requestId: quoteFor.id, quote: q } });
    if (!d.success) {
      setQuoteErr(d.error || t('Envoi impossible.', 'Unable to send.'));
    } else {
      setQuoteFor(null);
      setMsg('Devis envoyé au client. Vous pourrez partir dès qu\'il l\'aura accepté.');
      await load();
    }
    setBusyId(null);
  };

  const act = async (requestId: string, action: string) => {
    setBusyId(requestId);
    setMsg(null);
    const d: any = await api('/api/partner/requests/action', { method: 'POST', body: { requestId, action } });
    if (!d.success) setMsg(d.error || t('Action impossible.', 'Action not possible.'));
    else if (d.commission) setMsg(t(
      `Intervention terminée. Le client doit confirmer. La commission AfriSOS (${d.commission.commissionXof.toLocaleString()} FCFA, ${d.commission.ratePercent} %) sera prélevée sur votre solde après sa confirmation, ou 24 h sans contestation.`,
      `Job completed. The customer must confirm. The AfriSOS commission (${d.commission.commissionXof.toLocaleString()} FCFA, ${d.commission.ratePercent}%) will be deducted from your balance after their confirmation, or after 24h with no dispute.`
    ));
    await load();
    if (action === 'COMPLETE') onChanged();
    setBusyId(null);
  };

  const refuseChoice = async (requestId: string) => {
    setBusyId(requestId);
    const d: any = await api('/api/services/choice/refuse', { method: 'POST', body: { requestId } });
    if (!d.success) setMsg(d.error || t('Action impossible.', 'Action not possible.'));
    await load();
    setBusyId(null);
  };

  const nextStep: Record<string, { action: string; label: string }> = {
    ACCEPTED: { action: 'EN_ROUTE', label: t('Je pars', "I'm on my way") },
    EN_ROUTE: { action: 'ARRIVED', label: t('Je suis arrivé', "I've arrived") },
    ARRIVED: { action: 'START', label: t("Démarrer l'intervention", 'Start the job') },
    IN_PROGRESS: { action: 'COMPLETE', label: t('Terminer', 'Finish') },
  };
  const active = mine.filter(j => ['SENT', 'MATCHED', 'ACCEPTED', 'EN_ROUTE', 'ARRIVED', 'IN_PROGRESS'].includes(j.status));
  const past = mine.filter(j => !active.includes(j));

  if (loading) {
    return (
      <div className="flex justify-center py-8">
        <Loader2 className="w-5 h-5 animate-spin text-[#D4AF37]" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {msg && <div className="p-3 rounded-xl bg-[#D4AF37]/10 border border-[#D4AF37]/30 text-xs">{msg}</div>}

      <Section title={t(`Mes interventions en cours (${active.length})`, `My ongoing jobs (${active.length})`)}>
        {active.length === 0 && <Empty text={t('Aucune intervention en cours.', 'No ongoing jobs.')} />}
        {active.map(j => (
          <div key={j.requestId} className={`${card} space-y-2`}>
            <JobHead job={j} />
            {j.address && (
              <p className="text-[11px] flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-[#D4AF37]" />
                {j.address}
              </p>
            )}
            {j.clientPhone ? (
              <div data-testid="client-contact" className="flex items-center gap-2 text-[11px]">
                <span className="font-mono">📞 {j.clientPhone}</span>
                <a href={`tel:${j.clientPhone.replace(/\s+/g, '')}`} className={ghostBtn}>{t('Appeler', 'Call')}</a>
                <a href={`https://wa.me/${j.clientPhone.replace(/\D/g, '')}`} target="_blank" rel="noopener noreferrer" className={ghostBtn}>WhatsApp</a>
              </div>
            ) : (
              ['ACCEPTED', 'EN_ROUTE', 'ARRIVED', 'IN_PROGRESS'].includes(j.status) && (
                <p className="text-[10px] text-[#B8B3A5] light:text-[#756F66]">{t("Le client n'a pas laissé de numéro : échangez via AfriSOS.", 'The customer did not leave a number: message them through AfriSOS.')}</p>
              )
            )}
            {['ACCEPTED', 'EN_ROUTE', 'ARRIVED', 'IN_PROGRESS'].includes(j.status) && (
              <>
                <button type="button" data-testid="open-chat" onClick={() => setChatId(chatId === j.requestId ? null : j.requestId)} className={ghostBtn}>
                  💬 {t('Messagerie', 'Messaging')}
                </button>
                {chatId === j.requestId && <ServiceChat requestId={j.requestId} call={api} me="PARTNER" />}
              </>
            )}
            {j.quote && (
              <div className="p-2.5 rounded-xl border border-[#D4AF37]/40 space-y-1" data-testid="partner-quote-status">
                <p className="text-[11px] font-extrabold text-[#D4AF37]">
                  {j.quote.status === 'accepted' ? t('Devis accepté par le client', 'Quote accepted by the customer') : j.quote.status === 'refused' ? t('Devis refusé par le client', 'Quote declined by the customer') : t('Devis envoyé : en attente de la réponse du client', "Quote sent: awaiting the customer's response")}
                </p>
                <QuoteSummary quote={j.quote} />
              </div>
            )}
            {['ACCEPTED', 'EN_ROUTE', 'ARRIVED', 'IN_PROGRESS'].includes(j.status) && j.quote?.status !== 'accepted' && quoteFor?.id !== j.requestId && (
              <button type="button" data-testid="propose-quote" disabled={busyId === j.requestId} onClick={() => { setQuoteErr(null); setQuoteFor({ id: j.requestId, mode: 'propose' }); }} className={ghostBtn}>
                {j.quote ? t('Modifier mon devis', 'Edit my quote') : t('Proposer un devis', 'Propose a quote')}
              </button>
            )}
            {quoteFor?.id === j.requestId && quoteFor.mode === 'propose' && (
              <QuoteForm title={t('Mon devis', 'My quote')} submitLabel={t('Envoyer le devis', 'Send the quote')} busy={busyId === j.requestId} error={quoteErr} initial={j.quote || undefined} onSubmit={submitQuote} onCancel={() => setQuoteFor(null)} />
            )}
            {(j.needsQuote || j.quote) && j.quote?.status !== 'accepted' && nextStep[j.status] && (
              <p className="text-[10px] text-[#B8B3A5] light:text-[#756F66]" data-testid="quote-blocks">{t("Le client doit d'abord accepter votre devis avant que vous puissiez continuer.", 'The customer must first accept your quote before you can continue.')}</p>
            )}
            <div className="flex gap-2">
              {nextStep[j.status] && (
                <button type="button" disabled={busyId === j.requestId || ((j.needsQuote || Boolean(j.quote)) && j.quote?.status !== 'accepted')} onClick={() => act(j.requestId, nextStep[j.status].action)} className={`${goldBtn} flex-1`}>
                  {nextStep[j.status].label}
                </button>
              )}
              {['SENT', 'MATCHED', 'ACCEPTED'].includes(j.status) && (
                <button type="button" disabled={busyId === j.requestId} onClick={() => act(j.requestId, 'DECLINE')} className={ghostBtn}>
                  {t('Me désister', 'Back out')}
                </button>
              )}
              {j.status === 'SENT' || j.status === 'MATCHED' ? (
                <button type="button" disabled={busyId === j.requestId} onClick={() => j.needsQuote ? (setQuoteErr(null), setQuoteFor({ id: j.requestId, mode: 'accept' })) : act(j.requestId, 'ACCEPT')} className={goldBtn}>
                  {j.needsQuote ? t('Accepter avec un devis', 'Accept with a quote') : t('Accepter', 'Accept')}
                </button>
              ) : null}
            </div>
            {quoteFor?.id === j.requestId && quoteFor.mode === 'accept' && (
              <QuoteForm title={t('Le client demande un devis : remplissez-le pour accepter', 'The customer is requesting a quote: fill it in to accept')} submitLabel={t('Envoyer et accepter', 'Send and accept')} busy={busyId === j.requestId} error={quoteErr} onSubmit={submitQuote} onCancel={() => setQuoteFor(null)} />
            )}
          </div>
        ))}
      </Section>

      <Section title={t(`Nouvelles demandes dans mes services (${open.length})`, `New requests in my services (${open.length})`)}>
        {partner.availability !== 'AVAILABLE' && <Empty text={t('Passez « Disponible » pour recevoir des demandes en priorité.', 'Switch to "Available" to receive requests as a priority.')} />}
        {open.length === 0 && <Empty text={t('Aucune demande pour le moment. Cette liste se met à jour toute seule.', 'No requests at the moment. This list updates itself.')} />}
        {[...open].sort((a, b) => Number(Boolean(b.chosenForMe)) - Number(Boolean(a.chosenForMe))).map(j => (
          <div key={j.requestId} className={`${card} space-y-2 ${j.chosenForMe ? 'border-[#D4AF37]' : ''}`}>
            {j.chosenForMe && j.choiceExpiresAt && (
              <div data-testid="chosen-for-me" className="p-2.5 rounded-xl bg-[#D4AF37]/10 border border-[#D4AF37]/40 space-y-2">
                <p className="text-xs font-extrabold text-[#D4AF37]">⭐ {t('Un client vous a choisi', 'A customer has chosen you')}</p>
                <ChoiceCountdown expiresAt={j.choiceExpiresAt} totalSec={600} label={t("pour répondre avant l'ouverture à tous", 'to respond before it opens to everyone')} />
                <p className="text-[10px] text-[#B8B3A5] light:text-[#756F66]">{t("Acceptez dans l'application : c'est ce qui active le suivi et la protection AfriSOS.", 'Accept in the app: this is what activates AfriSOS tracking and protection.')}</p>
                <div className="flex gap-2">
                  <button type="button" data-testid="refuse-choice" disabled={busyId === j.requestId} onClick={() => refuseChoice(j.requestId)} className={ghostBtn}>{t('Refuser', 'Decline')}</button>
                  <button type="button" data-testid="open-chat" onClick={() => setChatId(chatId === j.requestId ? null : j.requestId)} className={ghostBtn}>💬 {t('Écrire au client', 'Message the customer')}</button>
                </div>
                {chatId === j.requestId && <ServiceChat requestId={j.requestId} call={api} me="PARTNER" />}
              </div>
            )}
            <JobHead job={j} />
            {j.area && <p className="text-[11px] text-[#B8B3A5] light:text-[#756F66]">{t(`Secteur : ${j.area}${typeof j.distanceKm === 'number' ? ` · à ${j.distanceKm} km de vous` : ''}`, `Area: ${j.area}${typeof j.distanceKm === 'number' ? ` · ${j.distanceKm} km from you` : ''}`)}</p>}
            {j.needsQuote && <p className="text-[11px] font-bold text-[#D4AF37]" data-testid="job-needs-quote">{t("Le client demande un devis avant l'intervention.", 'The customer is requesting a quote before the job.')}</p>}
            {quoteFor?.id === j.requestId && quoteFor.mode === 'accept' ? (
              <QuoteForm title={t('Votre devis', 'Your quote')} submitLabel={t('Envoyer et accepter', 'Send and accept')} busy={busyId === j.requestId} error={quoteErr} onSubmit={submitQuote} onCancel={() => setQuoteFor(null)} />
            ) : (
              <button type="button" disabled={busyId === j.requestId} onClick={() => j.needsQuote ? (setQuoteErr(null), setQuoteFor({ id: j.requestId, mode: 'accept' })) : act(j.requestId, 'ACCEPT')} className={`${goldBtn} w-full`}>
                {j.needsQuote ? t('Accepter avec un devis', 'Accept with a quote') : t('Accepter cette demande', 'Accept this request')}
              </button>
            )}
          </div>
        ))}
      </Section>

      {past.length > 0 && (
        <Section title={t('Historique récent', 'Recent history')}>
          {past.slice(0, 10).map(j => (
            <div key={j.requestId} className={`${card} space-y-1`}>
              <JobHead job={j} />
              {j.commission && (
                <p className="text-[11px] text-[#B8B3A5] light:text-[#756F66]">
                  {t(
                    `Commission ${j.commission.commissionXof.toLocaleString()} FCFA · net ${j.commission.partnerNetXof.toLocaleString()} FCFA · ${COMMISSION_LABELS[(j.commission as any).status] || ''}`,
                    `Commission ${j.commission.commissionXof.toLocaleString()} FCFA · net ${j.commission.partnerNetXof.toLocaleString()} FCFA · ${COMMISSION_LABELS_EN[(j.commission as any).status] || ''}`
                  )}
                </p>
              )}
            </div>
          ))}
        </Section>
      )}
    </div>
  );
};

const Section: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <div className="space-y-2">
    <span className="text-[10px] font-mono uppercase text-[#B8B3A5] light:text-[#756F66]">{title}</span>
    {children}
  </div>
);

const Empty: React.FC<{ text: string }> = ({ text }) => <p className="text-[11px] text-[#B8B3A5] light:text-[#756F66] px-1">{text}</p>;

const JobHead: React.FC<{ job: JobItem }> = ({ job }) => {
  const { t, lang } = useProLanguage();
  return (
    <div className="flex items-start justify-between gap-2">
      <div className="min-w-0">
        <div className="flex items-center gap-1.5 text-xs font-black">
          <Wrench className="w-3.5 h-3.5 text-[#D4AF37]" />
          {PARTNER_CATEGORY_LABELS[job.category] || job.category}
          {job.urgency === 'HIGH' || job.urgency === 'CRITICAL' ? <span className="text-[9px] px-1.5 py-0.5 rounded bg-red-500/20 text-red-400">{t('URGENT', 'URGENT')}</span> : null}
        </div>
        {job.description && <p className="text-[11px] mt-0.5 break-words">{job.description}</p>}
      </div>
      <div className="text-right shrink-0">
        <span className="text-[11px] font-black text-[#D4AF37] block">{job.estimatedPrice ? `${job.estimatedPrice.toLocaleString()} FCFA` : t('Prix à convenir', 'Price to be agreed')}</span>
        <span className="text-[10px] text-[#B8B3A5] light:text-[#756F66]">{(lang === 'en' ? STATUS_LABELS_EN[job.status] : STATUS_LABELS[job.status]) || job.status}</span>
      </div>
    </div>
  );
};

// ---------------------------------------------------------------------------

const PlanTab: React.FC<{ partner: MyPartner; plans: PartnerPlan[]; periodDays: number; onChanged: () => void; onOpenWallet?: () => void }> = ({ partner, plans, periodDays, onChanged, onOpenWallet }) => {
  const { t } = useProLanguage();
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const subscribe = async (plan: PartnerPlan) => {
    if (!window.confirm(t(
      `Payer ${plan.priceXof.toLocaleString()} FCFA avec vos crédits AfriSOS pour l'offre ${plan.name} (${periodDays} jours) ?`,
      `Pay ${plan.priceXof.toLocaleString()} FCFA with your AfriSOS credits for the ${plan.name} plan (${periodDays} days)?`
    ))) return;
    setBusy(plan.id);
    setMsg(null);
    const d: any = await api('/api/partner/plan/subscribe', { method: 'POST', body: { planId: plan.id } });
    if (d.success) {
      setMsg({ ok: true, text: t(`Offre ${plan.name} activée.`, `${plan.name} plan activated.`) });
      await onChanged();
    } else {
      setMsg({ ok: false, text: d.error || t("Impossible d'activer l'offre.", 'Unable to activate the plan.') });
    }
    setBusy(null);
  };

  return (
    <div className="space-y-3">
      {msg && (
        <div className={`p-3 rounded-xl text-xs flex gap-2 border ${msg.ok ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400' : 'bg-red-500/10 border-red-500/30 text-red-400'}`}>
          {msg.ok ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
          <span>{msg.text}</span>
        </div>
      )}
      {plans.map(p => {
        const current = p.id === partner.planId;
        return (
          <div key={p.id} className={`${card} space-y-2 ${current ? 'ring-2 ring-[#D4AF37]/60' : ''}`}>
            <div className="flex items-center justify-between">
              <span className="text-sm font-black flex items-center gap-1.5">
                {p.badge && <Crown className="w-3.5 h-3.5 text-[#D4AF37]" />}
                {p.name}
                {current && <span className="text-[9px] px-1.5 py-0.5 rounded bg-[#D4AF37] text-black">{t('ACTUELLE', 'CURRENT')}</span>}
              </span>
              <span className="text-xs font-black text-[#D4AF37]">{p.priceXof === 0 ? t('Gratuit', 'Free') : t(`${p.priceXof.toLocaleString()} FCFA / ${periodDays} j`, `${p.priceXof.toLocaleString()} FCFA / ${periodDays}d`)}</span>
            </div>
            <ul className="text-[11px] space-y-0.5 text-[#B8B3A5] light:text-[#756F66]">
              <li>• {t(`Commission AfriSOS : ${p.commissionRate} %`, `AfriSOS commission: ${p.commissionRate}%`)}</li>
              <li>• {p.maxActiveJobs === null ? t('Demandes acceptées en même temps : sans plafond fixe', 'Requests accepted at once: no fixed cap') : t(`Jusqu'à ${p.maxActiveJobs} demande(s) acceptée(s) en même temps`, `Up to ${p.maxActiveJobs} request(s) accepted at once`)}</li>
              <li>• {t(`Jusqu'à ${p.maxUnconfirmedJobs ?? 1} intervention(s) terminée(s) en attente de confirmation du client`, `Up to ${p.maxUnconfirmedJobs ?? 1} completed job(s) awaiting customer confirmation`)}</li>
              {p.perks.map(x => (
                <li key={x}>• {x}</li>
              ))}
            </ul>
            {current && p.id !== 'BASIC' && partner.planExpiresAt && (
              <p className="text-[10px] text-[#B8B3A5] light:text-[#756F66]">{t(`Valable jusqu'au ${new Date(partner.planExpiresAt).toLocaleDateString('fr-FR')}`, `Valid until ${new Date(partner.planExpiresAt).toLocaleDateString('en-GB')}`)}</p>
            )}
            {p.id !== 'BASIC' && (
              <button type="button" disabled={busy === p.id} onClick={() => subscribe(p)} className={`${goldBtn} w-full`}>
                {busy === p.id ? t('Paiement…', 'Paying…') : current ? t(`Renouveler (+${periodDays} jours)`, `Renew (+${periodDays} days)`) : t(`Choisir ${p.name}`, `Choose ${p.name}`)}
              </button>
            )}
          </div>
        );
      })}
      {onOpenWallet && (
        <button type="button" onClick={onOpenWallet} className={`${ghostBtn} w-full flex items-center justify-center gap-1.5`}>
          <WalletIcon className="w-3.5 h-3.5" />
          {t('Acheter des jetons', 'Buy tokens')}
        </button>
      )}
      <p className="text-[10px] text-[#B8B3A5] light:text-[#756F66]">
        {t(
          "Si une offre payante expire, vous repassez automatiquement à l'offre Essentiel. La commission est calculée sur chaque intervention terminée.",
          'If a paid plan expires, you automatically return to the Essentials plan. The commission is calculated on each completed job.'
        )}
      </p>
    </div>
  );
};

// ---------------------------------------------------------------------------

const StatsTab: React.FC = () => {
  const { t, lang } = useProLanguage();
  const [stats, setStats] = useState<any | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    (async () => {
      const d: any = await api('/api/partner/stats');
      if (!alive) return;
      if (d.success) setStats(d.stats);
      else setErr(d.error || t('Impossible de charger vos chiffres.', 'Unable to load your stats.'));
    })();
    return () => {
      alive = false;
    };
  }, []);

  if (err) return <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-400">{err}</div>;
  if (!stats) {
    return (
      <div className="flex justify-center py-8">
        <Loader2 className="w-5 h-5 animate-spin text-[#D4AF37]" />
      </div>
    );
  }
  const money = (n: number) => `${(Number(n) || 0).toLocaleString(lang === 'en' ? 'en-GB' : 'fr-FR')} FCFA`;
  const tile = (label: string, value: string, hint?: string) => (
    <div className={`${card} space-y-0.5`}>
      <p className="text-[10px] font-bold uppercase tracking-wide text-[#B8B3A5] light:text-[#756F66]">{label}</p>
      <p className="text-base font-black text-[#D4AF37]">{value}</p>
      {hint && <p className="text-[10px] text-[#B8B3A5] light:text-[#756F66]">{hint}</p>}
    </div>
  );
  const crit: [string, string][] = [
    ['punctuality', t('Ponctualité', 'Punctuality')],
    ['quality', t('Qualité du travail', 'Quality of work')],
    ['price', t('Prix', 'Price')],
    ['courtesy', t('Courtoisie', 'Courtesy')],
  ];
  return (
    <div className="space-y-3" data-testid="partner-stats">
      <div className="grid grid-cols-2 gap-2">
        {tile(t('Interventions terminées', 'Completed jobs'), String(stats.completed), t(`${stats.last30} sur les 30 derniers jours`, `${stats.last30} in the last 30 days`))}
        {tile(t('En cours', 'Ongoing'), String(stats.inProgress))}
        {tile(t('Gains nets', 'Net earnings'), money(stats.earnedNet), t('après commission AfriSOS', 'after AfriSOS commission'))}
        {tile(t('Note moyenne', 'Average rating'), stats.reviewCount ? `${Number(stats.rating).toFixed(1)} / 5` : '—', t(`${stats.reviewCount} avis`, `${stats.reviewCount} reviews`))}
        {tile(t('Commissions payées', 'Commissions paid'), money(stats.commissionPaid))}
        {tile(t('Commissions en attente', 'Commissions pending'), money(stats.commissionPending), t('après confirmation du client', "after the customer's confirmation"))}
      </div>
      {stats.reviewCount > 0 && (
        <Section title={t('Vos notes par critère', 'Your ratings by criteria')}>
          <div className={`${card} space-y-1.5`}>
            {crit.map(([k, label]) => (
              <div key={k} className="flex items-center justify-between gap-2 text-xs">
                <span>{label}</span>
                <span className="font-black text-[#D4AF37]">{stats.criteria?.[k] ? `${stats.criteria[k]} / 5` : '—'}</span>
              </div>
            ))}
          </div>
        </Section>
      )}
      <Section title={t('Derniers avis de vos clients', 'Latest reviews from your customers')}>
        {(stats.reviews || []).length === 0 && <Empty text={t("Pas encore d'avis. Ils apparaîtront ici après vos premières interventions confirmées.", 'No reviews yet. They will appear here after your first confirmed jobs.')} />}
        {(stats.reviews || []).map((r: any, i: number) => (
          <div key={i} className={`${card} space-y-1`}>
            <p className="text-xs font-black text-[#D4AF37]">{'★'.repeat(Math.max(0, Math.min(5, r.stars)))}{'☆'.repeat(5 - Math.max(0, Math.min(5, r.stars)))}</p>
            {r.comment && <p className="text-[11px]">{r.comment}</p>}
          </div>
        ))}
      </Section>
    </div>
  );
};

// ---------------------------------------------------------------------------

const ProfileTab: React.FC<{ partner: MyPartner }> = ({ partner }) => {
  const { t } = useProLanguage();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [preview, setPreview] = useState(false);
  const [photo, setPhoto] = useState('');
  const [facts, setFacts] = useState<PartnerProfile['facts']>(undefined);
  const [tagline, setTagline] = useState('');
  const [bio, setBio] = useState('');
  const [specialties, setSpecialties] = useState('');
  const [hours, setHours] = useState('');
  const [zones, setZones] = useState('');
  const [prices, setPrices] = useState<{ label: string; price: string }[]>([]);
  const [portfolio, setPortfolio] = useState<{ id: string; url: string; caption: string }[]>([]);

  useEffect(() => {
    let alive = true;
    (async () => {
      const d: any = await api('/api/partner/profile');
      if (!alive) return;
      if (d.success) {
        const p = d.profile || {};
        setPhoto(p.photo || '');
        setFacts(p.facts);
        setTagline(p.tagline || '');
        setBio(p.bio || '');
        setSpecialties((p.specialties || []).join(', '));
        setHours(p.hours || '');
        setZones(p.zones || '');
        setPrices((p.prices || []).map((x: any) => ({ label: x.label, price: String(x.price || '') })));
        setPortfolio((p.portfolio || []).map((x: any) => ({ id: x.id, url: x.url, caption: x.caption || '' })));
      } else {
        setMsg({ ok: false, text: d.error || t('Impossible de charger votre profil.', 'Unable to load your profile.') });
      }
      setLoading(false);
    })();
    return () => {
      alive = false;
    };
  }, []);

  const current = (): PartnerProfile => ({
    photo,
    facts,
    tagline,
    bio,
    specialties: specialties.split(',').map(x => x.trim()).filter(Boolean),
    hours,
    zones,
    prices: prices.filter(x => x.label.trim()).map(x => ({ label: x.label.trim(), price: Number(x.price) || 0 })),
    portfolio,
  });

  const addPhoto = async (file: File | undefined) => {
    if (!file) return;
    if (portfolio.length >= 12) {
      setMsg({ ok: false, text: t('Maximum 12 photos.', 'Maximum 12 photos.') });
      return;
    }
    setMsg(null);
    setUploading(true);
    try {
      const r: any = PartnerSimulation.isActive()
        ? { success: true, mediaUrl: URL.createObjectURL(file) }
        : await MediaUploadService.uploadFile(file, 'partners/portfolio');
      if (r.success && r.mediaUrl) setPortfolio(p => [...p, { id: `p${Date.now().toString(36)}`, url: r.mediaUrl as string, caption: '' }]);
      else setMsg({ ok: false, text: r.error || t("Échec de l'envoi de la photo.", 'Failed to upload the photo.') });
    } catch (e: any) {
      setMsg({ ok: false, text: e?.message || t("Échec de l'envoi de la photo.", 'Failed to upload the photo.') });
    } finally {
      setUploading(false);
    }
  };

  const changePhoto = async (file: File | undefined) => {
    if (!file) return;
    setMsg(null);
    setUploading(true);
    try {
      const r: any = PartnerSimulation.isActive()
        ? { success: true, mediaUrl: URL.createObjectURL(file) }
        : await MediaUploadService.uploadFile(file, 'partners/portfolio');
      if (r.success && r.mediaUrl) setPhoto(r.mediaUrl as string);
      else setMsg({ ok: false, text: r.error || t("Échec de l'envoi de la photo.", 'Failed to upload the photo.') });
    } catch (e: any) {
      setMsg({ ok: false, text: e?.message || t("Échec de l'envoi de la photo.", 'Failed to upload the photo.') });
    } finally {
      setUploading(false);
    }
  };

  const save = async () => {
    setSaving(true);
    setMsg(null);
    const { facts: _ignored, ...body } = current();
    const d: any = await api('/api/partner/profile', { method: 'POST', body });
    setSaving(false);
    setMsg(d.success ? { ok: true, text: t('Profil enregistré. Les clients le voient dans les résultats.', 'Profile saved. Customers see it in the results.') } : { ok: false, text: d.error || t("Impossible d'enregistrer.", 'Unable to save.') });
  };

  if (loading) {
    return (
      <div className="flex justify-center py-8">
        <Loader2 className="w-5 h-5 animate-spin text-[#D4AF37]" />
      </div>
    );
  }

  const heroInfo = {
    name: partner.displayName || partner.businessName,
    tier: partner.dossierTier,
    rating: partner.rating,
    reviewCount: partner.reviewCount,
    completedJobsCount: partner.completedJobsCount,
    categories: partner.serviceCategories,
    verified: true,
    availability: partner.availability,
  };
  const filled = [photo, tagline, bio, specialties, hours || zones, prices.length ? 'x' : '', portfolio.length >= 3 ? 'x' : ''].filter(Boolean).length;

  return (
    <div className="space-y-3" data-testid="partner-profile-tab">
      <div className={`${card} space-y-3`}>
        <p className="text-[10px] font-black uppercase tracking-wide text-[#D4AF37]">{t('Votre fiche, telle que la voient les clients', 'Your profile, as customers see it')}</p>
        <PartnerHero info={heroInfo} profile={current()} />
        <label className={`${ghostBtn} w-full flex items-center justify-center gap-1.5 cursor-pointer`}>
          <Upload className="w-3.5 h-3.5" />
          {uploading ? t('Envoi…', 'Uploading…') : photo ? t('Changer ma photo / mon logo', 'Change my photo / logo') : t('Ajouter ma photo / mon logo', 'Add my photo / logo')}
          <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" disabled={uploading} onChange={e => { changePhoto(e.target.files?.[0]); e.target.value = ''; }} />
        </label>
      </div>
      <div className={`${card} space-y-1`}>
        <div className="flex items-center justify-between text-xs font-black">
          <span>{t('Profil complété', 'Profile completed')}</span>
          <span className="text-[#D4AF37]">{filled}/7</span>
        </div>
        <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
          <div className="h-full bg-[#D4AF37]" style={{ width: `${(filled / 7) * 100}%` }} />
        </div>
        <p className="text-[10px] text-[#B8B3A5] light:text-[#756F66]">{t('Un profil complet avec au moins 3 photos de vos réalisations rassure les clients.', 'A complete profile with at least 3 photos of your work reassures customers.')}</p>
      </div>

      {msg && (
        <div className={`p-3 rounded-xl text-xs flex gap-2 border ${msg.ok ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400' : 'bg-red-500/10 border-red-500/30 text-red-400'}`}>
          {msg.ok ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
          <span>{msg.text}</span>
        </div>
      )}

      {preview ? (
        <div className={`${card} space-y-3`}>
          <p className="text-[10px] font-black uppercase tracking-wide text-[#D4AF37]">{t('Aperçu : ce que voit un client', 'Preview: what a customer sees')}</p>
          <PartnerProfileCard profile={current()} hero={heroInfo} />
          <button type="button" onClick={() => setPreview(false)} className={`${ghostBtn} w-full`}>{t('Revenir à la modification', 'Back to editing')}</button>
        </div>
      ) : (
        <>
          <Section title={t('Présentation', 'Introduction')}>
            <input className={inputCls} placeholder={t("Votre phrase d'accroche (ex : Dépannage auto 24h/24 à Yopougon)", 'Your tagline (e.g. 24/7 car repairs in Yopougon)')} maxLength={80} value={tagline} onChange={e => setTagline(e.target.value)} />
            <textarea className={inputCls} rows={4} placeholder={t('Présentez-vous : expérience, méthode de travail, ce qui vous distingue…', 'Introduce yourself: experience, way of working, what sets you apart…')} maxLength={600} value={bio} onChange={e => setBio(e.target.value)} />
            <input className={inputCls} placeholder={t('Spécialités, séparées par des virgules (ex : Batterie, Démarrage, Freins)', 'Specialties, separated by commas (e.g. Battery, Starting, Brakes)')} value={specialties} onChange={e => setSpecialties(e.target.value)} />
            <input className={inputCls} placeholder={t('Horaires (ex : Lun-Sam 7h-20h, urgences 24h/24)', 'Hours (e.g. Mon-Sat 7am-8pm, 24/7 emergencies)')} maxLength={120} value={hours} onChange={e => setHours(e.target.value)} />
            <input className={inputCls} placeholder={t('Zones couvertes (ex : Yopougon, Abobo, Cocody)', 'Areas covered (e.g. Yopougon, Abobo, Cocody)')} maxLength={120} value={zones} onChange={e => setZones(e.target.value)} />
          </Section>

          <Section title={t('Tarifs indicatifs', 'Indicative prices')}>
            {prices.map((x, i) => (
              <div key={i} className="flex gap-2">
                <input className={inputCls} placeholder={t('Service (ex : Déplacement)', 'Service (e.g. Call-out)')} value={x.label} onChange={e => setPrices(p => p.map((y, j) => (j === i ? { ...y, label: e.target.value } : y)))} />
                <input className={`${inputCls} !w-28`} inputMode="numeric" placeholder="FCFA" value={x.price} onChange={e => setPrices(p => p.map((y, j) => (j === i ? { ...y, price: e.target.value.replace(/\D/g, '') } : y)))} />
                <button type="button" aria-label={t('Retirer', 'Remove')} onClick={() => setPrices(p => p.filter((_, j) => j !== i))} className={ghostBtn}>✕</button>
              </div>
            ))}
            {prices.length < 10 && (
              <button type="button" onClick={() => setPrices(p => [...p, { label: '', price: '' }])} className={ghostBtn}>{t('+ Ajouter un tarif', '+ Add a price')}</button>
            )}
            <p className="text-[10px] text-[#B8B3A5] light:text-[#756F66]">{t('Laissez 0 ou vide pour « sur devis ».', 'Leave 0 or empty for "quote on request".')}</p>
          </Section>

          <Section title={t(`Portfolio : vos réalisations (${portfolio.length}/12)`, `Portfolio: your work (${portfolio.length}/12)`)}>
            <div className="grid grid-cols-3 gap-2">
              {portfolio.map(ph => (
                <div key={ph.id} className="space-y-1">
                  <div className="relative aspect-square rounded-lg overflow-hidden bg-black/20">
                    <img src={ph.url} alt={ph.caption || t('Réalisation', 'Work')} className="w-full h-full object-cover" />
                    <button type="button" aria-label={t('Retirer la photo', 'Remove the photo')} onClick={() => setPortfolio(p => p.filter(x => x.id !== ph.id))} className="absolute top-1 right-1 w-6 h-6 rounded-full bg-black/70 text-white text-[11px] cursor-pointer">✕</button>
                  </div>
                  <input className="w-full px-1.5 py-1 rounded-md bg-transparent border border-white/10 text-[10px]" placeholder={t('Légende', 'Caption')} maxLength={120} value={ph.caption} onChange={e => setPortfolio(p => p.map(x => (x.id === ph.id ? { ...x, caption: e.target.value } : x)))} />
                </div>
              ))}
            </div>
            {portfolio.length < 12 && (
              <label className="flex items-center justify-center gap-2 p-3 rounded-xl border border-dashed border-[#D4AF37]/40 cursor-pointer text-xs font-bold">
                <Upload className="w-4 h-4 text-[#D4AF37]" />
                {uploading ? t('Envoi…', 'Uploading…') : t('Ajouter une photo', 'Add a photo')}
                <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" disabled={uploading} onChange={e => { addPhoto(e.target.files?.[0]); e.target.value = ''; }} />
              </label>
            )}
          </Section>

          <div className="flex gap-2">
            <button type="button" onClick={() => setPreview(true)} className={`${ghostBtn} flex-1`}>{t('Voir comme un client', 'View as a customer')}</button>
            <button type="button" disabled={saving || uploading} onClick={save} className={`${goldBtn} flex-1`}>{saving ? t('Enregistrement…', 'Saving…') : t('Enregistrer', 'Save')}</button>
          </div>
        </>
      )}
    </div>
  );
};

// ---------------------------------------------------------------------------

/** Résumé en haut du tableau de bord + rappel pour compléter le profil. N'affiche rien si les données manquent. */
const PartnerSummary: React.FC<{ onOpenProfile: () => void }> = ({ onOpenProfile }) => {
  const { t, lang } = useProLanguage();
  const [stats, setStats] = useState<any | null>(null);
  const [filled, setFilled] = useState<number | null>(null);
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const [s, p]: any[] = await Promise.all([api('/api/partner/stats'), api('/api/partner/profile')]);
        if (!alive) return;
        if (s?.success) setStats(s.stats);
        if (p?.success) {
          const pr = p.profile || {};
          setFilled([pr.photo, pr.tagline, pr.bio, (pr.specialties || []).length, pr.hours || pr.zones, (pr.prices || []).length, (pr.portfolio || []).length >= 3].filter(Boolean).length);
        }
      } catch {
        /* le résumé est facultatif */
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  if (!stats && filled === null) return null;
  const money = (n: number) => `${(Number(n) || 0).toLocaleString(lang === 'en' ? 'en-GB' : 'fr-FR')} FCFA`;
  const cell = (label: string, value: string) => (
    <div className="text-center">
      <p className="text-sm font-black text-[#D4AF37]">{value}</p>
      <p className="text-[9px] font-bold uppercase tracking-wide text-[#B8B3A5] light:text-[#756F66]">{label}</p>
    </div>
  );
  return (
    <div className="space-y-2" data-testid="partner-summary">
      {filled !== null && filled < 5 && (
        <button type="button" onClick={onOpenProfile} className="w-full text-left p-3 rounded-2xl bg-[#D4AF37]/10 border border-[#D4AF37]/40 cursor-pointer active:scale-[0.99]">
          <p className="text-xs font-black text-[#D4AF37]">{t(`Complétez votre profil (${filled}/7)`, `Complete your profile (${filled}/7)`)}</p>
          <p className="text-[11px] text-[#B8B3A5] light:text-[#756F66]">{t('Une photo, une présentation et 3 réalisations rassurent les clients et vous valent plus de demandes. Touchez pour compléter.', 'A photo, an introduction and 3 pieces of work reassure customers and bring you more requests. Tap to complete it.')}</p>
        </button>
      )}
      {stats && (
        <div className={`${card} grid grid-cols-4 gap-1`}>
          {cell(t('Gains nets', 'Net earnings'), money(stats.earnedNet))}
          {cell(t('Interventions', 'Jobs'), String(stats.completed))}
          {cell(t('Note', 'Rating'), stats.reviewCount ? Number(stats.rating).toFixed(1) : '—')}
          {cell(t('En cours', 'Ongoing'), String(stats.inProgress))}
        </div>
      )}
    </div>
  );
};

// ---------------------------------------------------------------------------

const TOUR_STEPS: { title: string; text: string; tab?: 'jobs' | 'stats' | 'profile' | 'plan' }[] = [
  { title: 'Passez « Disponible »', text: 'Touchez le bouton en haut pour recevoir les nouvelles demandes près de vous. Hors ligne, vous ne recevez rien.', tab: 'jobs' },
  { title: 'Acceptez et avancez', text: 'Dans « Demandes », touchez Accepter, puis suivez les boutons : Je pars, Je suis arrivé, Démarrer, Terminer.', tab: 'jobs' },
  { title: 'Soignez votre portfolio', text: 'Une photo, une présentation et 3 réalisations rassurent les clients et vous valent plus de demandes.', tab: 'profile' },
  { title: 'Gardez du solde dans la Boutique', text: "La commission AfriSOS est prélevée après la confirmation du client. Gardez au moins ce montant dans votre Wallet pour pouvoir accepter.", tab: 'plan' },
  { title: 'Votre offre', text: "Essentiel est gratuit. Pro et Premium baissent la commission, donnent plus de demandes en même temps et vous mettent en avant. Le reste, vous le découvrirez en chemin.", tab: 'plan' },
];

const TOUR_STEPS_EN: { title: string; text: string; tab?: 'jobs' | 'stats' | 'profile' | 'plan' }[] = [
  { title: 'Switch to "Available"', text: 'Tap the button at the top to receive new requests near you. Offline, you receive nothing.', tab: 'jobs' },
  { title: 'Accept and move forward', text: 'In "Requests", tap Accept, then follow the buttons: On my way, Arrived, Start, Finish.', tab: 'jobs' },
  { title: 'Take care of your portfolio', text: 'A photo, an introduction and 3 pieces of work reassure customers and bring you more requests.', tab: 'profile' },
  { title: 'Keep a balance in the Shop', text: "The AfriSOS commission is deducted after the customer's confirmation. Keep at least that amount in your Wallet so you can accept.", tab: 'plan' },
  { title: 'Your plan', text: "Essentials is free. Pro and Premium lower the commission, give you more requests at once and put you forward. You'll discover the rest along the way.", tab: 'plan' },
];

/** Guide de bienvenue en 5 points : on peut le suivre ou le passer, et le revoir quand on veut. */
const PartnerTour: React.FC<{ partnerId: string; simulated: boolean; simShow?: boolean; onGoTab: (t: 'jobs' | 'stats' | 'profile' | 'plan') => void }> = ({ partnerId, simulated, simShow, onGoTab }) => {
  const { t, lang } = useProLanguage();
  const steps = lang === 'en' ? TOUR_STEPS_EN : TOUR_STEPS;
  const storageKey = `afrisos_partner_tour_v1_${partnerId}`;
  const seen = (): boolean => {
    try {
      return localStorage.getItem(storageKey) === '1';
    } catch {
      return false;
    }
  };
  const [open, setOpen] = useState<boolean>(() => (simulated ? Boolean(simShow) : !seen()));
  const [i, setI] = useState(0);
  const close = () => {
    setOpen(false);
    setI(0);
    if (!simulated) {
      try {
        localStorage.setItem(storageKey, '1');
      } catch {
        /* le guide pourra se rouvrir : sans gravité */
      }
    }
  };
  if (!open) {
    return (
      <button type="button" data-testid="partner-tour-reopen" onClick={() => setOpen(true)} className="text-[11px] font-bold text-[#D4AF37] underline cursor-pointer px-1">
        {t('Revoir le guide de bienvenue', 'Review the welcome guide')}
      </button>
    );
  }
  const step = steps[i];
  const last = i === steps.length - 1;
  return (
    <div data-testid="partner-tour" className="fixed inset-0 z-[150] bg-black/70 backdrop-blur-lg flex items-end sm:items-center justify-center p-4" role="dialog" aria-modal="true">
      <div className="w-full max-w-md rounded-3xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-[#D4AF37]/50 p-5 space-y-3 text-[#F5F1E6] light:text-[#2D2821]">
        <p className="text-[10px] font-black uppercase tracking-wide text-[#D4AF37]">{i === 0 ? t('Bienvenue chez AfriSOS, partenaire !', 'Welcome to AfriSOS, partner!') : t('Guide de bienvenue', 'Welcome guide')} · {i + 1}/{steps.length}</p>
        <h3 className="text-base font-black">{step.title}</h3>
        <p className="text-xs leading-relaxed">{step.text}</p>
        <div className="flex gap-1.5 justify-center">
          {steps.map((_, k) => (
            <span key={k} className={`h-1.5 rounded-full ${k === i ? 'w-5 bg-[#D4AF37]' : 'w-1.5 bg-white/20'}`} />
          ))}
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={close} className={`${ghostBtn} flex-1`}>{t('Passer', 'Skip')}</button>
          <button
            type="button"
            onClick={() => {
              if (step.tab) onGoTab(step.tab);
              if (last) close();
              else setI(i + 1);
            }}
            className={`${goldBtn} flex-1`}
          >
            {last ? t('Terminer', 'Finish') : t('Suivant', 'Next')}
          </button>
        </div>
      </div>
    </div>
  );
};
