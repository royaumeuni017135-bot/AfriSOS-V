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
import { QuoteForm, QuoteSummary, type QuoteDraft } from '../Services/QuoteUi';
import type { ServiceQuote } from '../../shared/serviceQuote';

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

const COMMISSION_LABELS: Record<string, string> = {
  PENDING_CONFIRMATION: 'en attente de confirmation du client',
  DISPUTED: 'contestée par le client, AfriSOS examine',
  CHARGED: 'prélevée',
  PARTIAL: 'prélevée en partie (solde insuffisant)',
  WAIVED: 'annulée',
  REFUNDED: 'remboursée',
};

async function api<T = any>(path: string, init?: { method?: string; body?: any }): Promise<T & { success?: boolean; error?: string }> {
  // Simulation Fondateur : aucun appel serveur, tout reste en mémoire.
  if (PartnerSimulation.isActive()) return PartnerSimulation.handle(path, init) as any;
  const token = await (auth.currentUser as any)?.getIdToken?.();
  if (!token) return { success: false, error: 'Connectez-vous pour continuer.' } as any;
  const res = await fetch(path, {
    method: init?.method || 'GET',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: init?.body ? JSON.stringify(init.body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok && !data.error) data.error = 'Erreur serveur.';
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
      setError(d.error || 'Le délai de modification est dépassé.');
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
      setError(d.error || 'Impossible de charger votre espace.');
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

  const title = partner ? 'Mon espace prestataire' : 'Devenir prestataire';
  const subtitle = partner ? partner.displayName || partner.businessName : 'Proposez vos services aux citoyens';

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
                  {id === 'jobs' ? 'Demandes' : id === 'stats' ? 'Chiffres' : id === 'profile' ? 'Portfolio' : 'Mon offre'}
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
            <p className="text-xs">Votre fiche prestataire est actuellement « {partner.status} ». Contactez le support AfriSOS pour en savoir plus.</p>
          </div>
        )}

        {!loading && !error && !partner && application?.status === 'PENDING' && !editInitial && (
          <div className={`${card} text-center space-y-2`}>
            <Clock className="w-8 h-8 mx-auto text-[#D4AF37]" />
            <h3 className="text-sm font-black">Candidature en cours d'examen</h3>
            <p className="text-xs text-[#B8B3A5] light:text-[#756F66]">
              L'équipe AfriSOS vérifie vos documents. Vous verrez votre espace ici dès que votre fiche sera validée.
            </p>
            {application?.tier && application.tier !== 'INCOMPLETE' && (
              <div className="flex justify-center"><PartnerTierBadge tier={application.tier} /></div>
            )}
            {application?.editableUntil && (
              <>
                <p className="text-[11px] text-[#B8B3A5] light:text-[#756F66]">
                  Vous pouvez encore compléter ou corriger votre dossier jusqu'à {new Date(application.editableUntil).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}. Passé ce délai, il sera verrouillé pour l'examen.
                </p>
                <button type="button" data-testid="partner-edit-application" onClick={openEdit} className={goldBtn}>Modifier mon dossier</button>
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
            rejection={application?.status === 'REJECTED' ? application.rejectionReason || 'Votre dernière candidature n\'a pas été retenue.' : null}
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

const Intro: React.FC<{ plans: PartnerPlan[]; periodDays: number; rejection: string | null; onStart: () => void }> = ({ plans, periodDays, rejection, onStart }) => (
  <div className="space-y-4">
    {rejection && (
      <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-300">
        <b>Candidature précédente refusée :</b> {rejection}
        <br />
        Vous pouvez corriger et redéposer une candidature.
      </div>
    )}
    <div className={card}>
      <h3 className="text-sm font-black mb-1">Recevez des clients près de chez vous</h3>
      <p className="text-xs text-[#B8B3A5] light:text-[#756F66]">
        Dépanneur, mécanicien, serrurier, chauffeur… Déposez votre candidature avec vos documents. Une fois validée par AfriSOS, vous accédez à votre tableau de bord : demandes de clients, disponibilité, statistiques et offres.
      </p>
    </div>
    {plans.length > 0 && (
      <div className="space-y-2">
        <span className="text-[10px] font-mono uppercase text-[#B8B3A5] light:text-[#756F66]">Offres prestataires</span>
        {plans.map(p => (
          <div key={p.id} className={card}>
            <div className="flex items-center justify-between">
              <span className="text-xs font-black">{p.name}</span>
              <span className="text-xs font-black text-[#D4AF37]">{p.priceXof === 0 ? 'Gratuit' : `${p.priceXof.toLocaleString()} FCFA / ${periodDays} j`}</span>
            </div>
            <p className="text-[11px] mt-1 text-[#B8B3A5] light:text-[#756F66]">Commission AfriSOS : {p.commissionRate} % par intervention terminée</p>
          </div>
        ))}
      </div>
    )}
    <button type="button" onClick={onStart} className={`${goldBtn} w-full`}>
      Déposer ma candidature
    </button>
  </div>
);

// ---------------------------------------------------------------------------

const sectionTitle = 'text-[10px] font-mono uppercase tracking-wider text-[#D4AF37] pt-2';
const labelCls = 'text-[10px] font-mono uppercase text-[#B8B3A5] light:text-[#756F66]';

const ApplyForm: React.FC<{ onDone: () => void; initial?: Record<string, any> | null }> = ({ onDone, initial }) => {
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
      else setErr(r.error || `Échec de l'envoi : ${label}`);
    } catch (e: any) {
      setErr(e?.message || `Échec de l'envoi : ${label}`);
    } finally {
      setUploading(null);
    }
  };

  const getGps = () => {
    setErr(null);
    if (!('geolocation' in navigator)) {
      setErr("Votre téléphone ne permet pas la localisation. Indiquez l'adresse à la place.");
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
        setErr("Position non récupérée : autorisez la localisation, ou indiquez l'adresse à la place.");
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
      setErr("Ajoutez votre pièce d'identité (recto) et un selfie avec la pièce.");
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
    else setErr(d.error || "Impossible d'envoyer la candidature.");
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
      <span className="text-[10px] shrink-0">{uploading === def.label ? 'Envoi…' : docs[def.id] ? '✅ Ajouté' : 'Choisir'}</span>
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
        <b>Rapide :</b> seuls les champs marqués * sont obligatoires (nom, services, identité, téléphone, adresse, pièce + selfie). Tout le reste est facultatif : plus vous en remplissez, plus votre dossier est classé haut (Bronze, Argent, Or). Vous pouvez compléter plus tard.
      </div>
      <p className={sectionTitle}>1 · Votre activité</p>
      <div className="flex gap-1.5">
        <button type="button" className={chip(f.providerType === 'INDIVIDUAL')} onClick={() => set('providerType', 'INDIVIDUAL')}>Je suis indépendant</button>
        <button type="button" className={chip(f.providerType === 'COMPANY')} onClick={() => set('providerType', 'COMPANY')}>Je représente une entreprise</button>
      </div>
      {inp('businessName', 'Nom de votre activité / enseigne *', { maxLength: 80, required: true })}
      {inp('displayName', 'Nom affiché aux clients (facultatif)', { maxLength: 80 })}
      <select className={inputCls} value={f.legalForm} onChange={e => set('legalForm', e.target.value)}>
        {LEGAL_FORMS.map(l => (
          <option key={l.id} value={l.id}>{l.label}</option>
        ))}
      </select>
      <div>
        <span className={labelCls}>Vos services * (6 maximum)</span>
        <div className="flex flex-wrap gap-1.5 mt-1.5">
          {PARTNER_CATEGORY_IDS.map(id => (
            <button key={id} type="button" onClick={() => toggle(categories, setCategories, id, 6)} className={chip(categories.includes(id))}>
              {PARTNER_CATEGORY_LABELS[id]}
            </button>
          ))}
        </div>
      </div>
      <textarea className={`${inputCls} resize-none`} rows={4} placeholder="Décrivez vos services (20 caractères minimum) *" value={f.description || ''} onChange={e => set('description', e.target.value)} maxLength={600} required />
      <div className="grid grid-cols-2 gap-2">
        {inp('experienceYears', "Années d'expérience", { inputMode: 'numeric', onChange: (e: any) => set('experienceYears', e.target.value.replace(/\D/g, '').slice(0, 2)) })}
        {inp('teamSize', "Taille de l'équipe", { inputMode: 'numeric', onChange: (e: any) => set('teamSize', e.target.value.replace(/\D/g, '').slice(0, 3)) })}
      </div>
      <textarea className={`${inputCls} resize-none`} rows={2} placeholder="Matériel / équipement (outils, véhicule, machines…)" value={f.equipment || ''} onChange={e => set('equipment', e.target.value)} maxLength={300} />
      <textarea className={`${inputCls} resize-none`} rows={2} placeholder="Tarifs indicatifs (ex. déplacement 3 000 F, main d'œuvre dès 5 000 F)" value={f.priceInfo || ''} onChange={e => set('priceInfo', e.target.value)} maxLength={300} />
      {inp('certifications', 'Diplômes, formations, agréments (facultatif)', { maxLength: 300 })}

      <p className={sectionTitle}>2 · Identité du responsable</p>
      {inp('fullName', "Nom complet (comme sur la pièce) *", { maxLength: 100, required: true })}
      <div className="grid grid-cols-2 gap-2">
        <div>
          <span className={labelCls}>Date de naissance</span>
          <input type="date" className={inputCls} value={f.birthDate || ''} onChange={e => set('birthDate', e.target.value)} />
        </div>
        {inp('nationality', 'Nationalité', { maxLength: 40 })}
      </div>
      <select className={inputCls} value={f.idType} onChange={e => set('idType', e.target.value)}>
        {ID_TYPES.map(t => (
          <option key={t.id} value={t.id}>{t.label}</option>
        ))}
      </select>
      <div className="grid grid-cols-2 gap-2">
        {inp('idNumber', 'N° de la pièce *', { maxLength: 40, required: true })}
        <div>
          <span className={labelCls}>Date d'expiration</span>
          <input type="date" className={inputCls} value={f.idExpiry || ''} onChange={e => set('idExpiry', e.target.value)} />
        </div>
      </div>
      {inp('homeAddress', 'Adresse du domicile (commune, quartier, rue)', { maxLength: 160 })}

      <p className={sectionTitle}>3 · Statut légal (RCCM, impôts)</p>
      <label className="flex items-start gap-2 text-[11px]">
        <input type="checkbox" checked={hasRccm} onChange={e => set('hasRccm', e.target.checked)} className="mt-0.5" />
        <span>J'ai un RCCM (registre du commerce). Sinon, laissez décoché : « pas encore de RCCM » est accepté, mais votre dossier sera classé plus bas.</span>
      </label>
      {hasRccm && (
        <>
          {inp('rccmNumber', 'N° RCCM (ex. CI-ABJ-2023-B-12345)', { maxLength: 40 })}
          <div>
            <span className={labelCls}>Date d'immatriculation</span>
            <input type="date" className={inputCls} value={f.rccmDate || ''} onChange={e => set('rccmDate', e.target.value)} />
          </div>
          {inp('nccNumber', 'N° de compte contribuable (NCC) / DFE', { maxLength: 30 })}
        </>
      )}

      <p className={sectionTitle}>4 · Contacts</p>
      {inp('phone', 'Téléphone principal (ex. 07 00 00 00 00) *', { inputMode: 'tel', required: true })}
      <div className="grid grid-cols-2 gap-2">
        {inp('whatsapp', 'WhatsApp (si différent)', { inputMode: 'tel' })}
        {inp('proEmail', 'E-mail professionnel', { type: 'email', maxLength: 100 })}
      </div>
      <div className="grid grid-cols-2 gap-2">
        {inp('emergencyName', "Personne à prévenir", { maxLength: 80 })}
        {inp('emergencyPhone', 'Son téléphone', { inputMode: 'tel' })}
      </div>
      {inp('social', 'Page Facebook / TikTok / site (facultatif)', { maxLength: 160 })}

      <p className={sectionTitle}>5 · Localisation du service</p>
      <div className="flex flex-wrap gap-1.5">
        <button type="button" className={chip(f.locationType === 'FIXED')} onClick={() => set('locationType', 'FIXED')}>Lieu fixe (atelier, boutique)</button>
        <button type="button" className={chip(f.locationType === 'MOBILE')} onClick={() => set('locationType', 'MOBILE')}>Je me déplace</button>
        <button type="button" className={chip(f.locationType === 'BOTH')} onClick={() => set('locationType', 'BOTH')}>Les deux</button>
      </div>
      <div className="grid grid-cols-2 gap-2">
        {inp('city', 'Ville *', { maxLength: 60, required: true })}
        {inp('commune', 'Commune (ex. Yopougon) *', { maxLength: 60 })}
      </div>
      {inp('zone', 'Quartier / zone principale', { maxLength: 60 })}
      {inp('address', fixed ? "Adresse exacte de l'atelier / boutique *" : 'Point de départ habituel', { maxLength: 200 })}
      {inp('landmark', 'Point de repère (ex. en face de la pharmacie…)', { maxLength: 160 })}
      <button type="button" onClick={getGps} disabled={gpsBusy} className={`${ghostBtn} w-full flex items-center justify-center gap-1.5`}>
        <MapPin className="w-3.5 h-3.5" />
        {gpsBusy ? 'Recherche de la position…' : gps ? `Position enregistrée (±${Math.round(gps.accuracy)} m) — actualiser` : 'Enregistrer ma position GPS (je suis sur place)'}
      </button>
      <p className="text-[10px] text-[#B8B3A5] light:text-[#756F66]">Faites ce geste depuis votre lieu de service pour une position fiable. Elle n'est vue que par l'équipe AfriSOS.</p>
      <div className="grid grid-cols-2 gap-2">
        {inp('radiusKm', 'Rayon d\'intervention (km)', { inputMode: 'numeric', onChange: (e: any) => set('radiusKm', e.target.value.replace(/\D/g, '').slice(0, 3)) })}
        {inp('hours', 'Horaires (ex. 7h–19h)', { maxLength: 120 })}
      </div>
      <label className="flex items-center gap-2 text-[11px]">
        <input type="checkbox" checked={f.available247 === true} onChange={e => set('available247', e.target.checked)} />
        Disponible 24h/24 (urgences)
      </label>
      <div>
        <span className={labelCls}>Langues parlées</span>
        <div className="flex flex-wrap gap-1.5 mt-1.5">
          {LANGUAGES.map(l => (
            <button key={l} type="button" onClick={() => toggle(languages, setLanguages, l)} className={chip(languages.includes(l))}>{l}</button>
          ))}
        </div>
      </div>
      <div>
        <span className={labelCls}>Moyens de paiement acceptés</span>
        <div className="flex flex-wrap gap-1.5 mt-1.5">
          {PAYMENT_METHODS.map(p => (
            <button key={p.id} type="button" onClick={() => toggle(payments, setPayments, p.id)} className={chip(payments.includes(p.id))}>{p.label}</button>
          ))}
        </div>
      </div>

      <p className={sectionTitle}>6 · Références</p>
      {refs.map((r, i) => (
        <div key={i} className="grid grid-cols-3 gap-2">
          <input className={inputCls} placeholder="Nom" value={r.name} onChange={e => setRefs(p => p.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} maxLength={80} />
          <input className={inputCls} placeholder="Téléphone" value={r.phone} onChange={e => setRefs(p => p.map((x, j) => (j === i ? { ...x, phone: e.target.value } : x)))} inputMode="tel" />
          <input className={inputCls} placeholder="Lien (client…)" value={r.relation} onChange={e => setRefs(p => p.map((x, j) => (j === i ? { ...x, relation: e.target.value } : x)))} maxLength={40} />
        </div>
      ))}
      {refs.length < 2 && (
        <button type="button" className={ghostBtn} onClick={() => setRefs(p => [...p, { name: '', phone: '', relation: '' }])}>+ Ajouter une 2e référence</button>
      )}

      <p className={sectionTitle}>7 · Documents (photos nettes)</p>
      <div className="space-y-2">{docDefs.map(fileRow)}</div>
      <p className="text-[10px] text-[#B8B3A5] light:text-[#756F66]">
        Plus votre dossier est complet, plus votre classement est haut (Bronze, Argent, Or) et plus les clients vous font confiance. Vos documents restent privés : seule l'équipe AfriSOS peut les consulter.
      </p>
      <div data-testid="partner-rules" className="rounded-xl border border-[#D4AF37]/30 bg-[#D4AF37]/5 p-3 space-y-1.5">
        <p className="text-[11px] font-extrabold text-[#D4AF37]">{PARTNER_RULES_TITLE}</p>
        <ol className="list-decimal pl-4 space-y-1 text-[10px] leading-snug">
          {PARTNER_RULES.map((r, i) => <li key={i}>{r}</li>)}
        </ol>
      </div>
      <label className="flex items-start gap-2 text-[11px]">
        <input type="checkbox" checked={acceptTerms} onChange={e => setAcceptTerms(e.target.checked)} className="mt-0.5" />
        <span>J'ai lu les règles ci-dessus et je les accepte. J'atteste que ces informations sont exactes, j'accepte qu'AfriSOS vérifie mon dossier (y compris auprès des registres officiels) et la commission sur chaque intervention terminée.</span>
      </label>
      <button type="submit" disabled={submitting || !!uploading || !acceptTerms || categories.length === 0} className={`${goldBtn} w-full`}>
        {submitting ? 'Envoi…' : 'Envoyer ma candidature'}
      </button>
    </form>
  );
};

// ---------------------------------------------------------------------------

const PartnerHeaderCard: React.FC<{ partner: MyPartner; onChanged: () => void }> = ({ partner, onChanged }) => {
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
            {partner.completedJobsCount} intervention(s) · note {partner.rating ? partner.rating.toFixed(1) : '—'} ({partner.reviewCount})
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
          {online ? 'Disponible (appuyer pour se mettre hors ligne)' : 'Hors ligne (appuyer pour se rendre disponible)'}
        </button>
        {online && (
          <button type="button" disabled={busy} onClick={() => setAvailability('BUSY')} className={ghostBtn}>
            Occupé
          </button>
        )}
      </div>
    </div>
  );
};

// ---------------------------------------------------------------------------

const JobsTab: React.FC<{ partner: MyPartner; onChanged: () => void }> = ({ partner, onChanged }) => {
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
      setMsg(d.error || 'Impossible de charger les demandes.');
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
      setQuoteErr(d.error || 'Envoi impossible.');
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
    if (!d.success) setMsg(d.error || 'Action impossible.');
    else if (d.commission) setMsg(`Intervention terminée. Le client doit confirmer. La commission AfriSOS (${d.commission.commissionXof.toLocaleString()} FCFA, ${d.commission.ratePercent} %) sera prélevée sur votre solde après sa confirmation, ou 24 h sans contestation.`);
    await load();
    if (action === 'COMPLETE') onChanged();
    setBusyId(null);
  };

  const refuseChoice = async (requestId: string) => {
    setBusyId(requestId);
    const d: any = await api('/api/services/choice/refuse', { method: 'POST', body: { requestId } });
    if (!d.success) setMsg(d.error || 'Action impossible.');
    await load();
    setBusyId(null);
  };

  const nextStep: Record<string, { action: string; label: string }> = {
    ACCEPTED: { action: 'EN_ROUTE', label: 'Je pars' },
    EN_ROUTE: { action: 'ARRIVED', label: 'Je suis arrivé' },
    ARRIVED: { action: 'START', label: "Démarrer l'intervention" },
    IN_PROGRESS: { action: 'COMPLETE', label: 'Terminer' },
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

      <Section title={`Mes interventions en cours (${active.length})`}>
        {active.length === 0 && <Empty text="Aucune intervention en cours." />}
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
                <a href={`tel:${j.clientPhone.replace(/\s+/g, '')}`} className={ghostBtn}>Appeler</a>
                <a href={`https://wa.me/${j.clientPhone.replace(/\D/g, '')}`} target="_blank" rel="noopener noreferrer" className={ghostBtn}>WhatsApp</a>
              </div>
            ) : (
              ['ACCEPTED', 'EN_ROUTE', 'ARRIVED', 'IN_PROGRESS'].includes(j.status) && (
                <p className="text-[10px] text-[#B8B3A5] light:text-[#756F66]">Le client n'a pas laissé de numéro : échangez via AfriSOS.</p>
              )
            )}
            {['ACCEPTED', 'EN_ROUTE', 'ARRIVED', 'IN_PROGRESS'].includes(j.status) && (
              <>
                <button type="button" data-testid="open-chat" onClick={() => setChatId(chatId === j.requestId ? null : j.requestId)} className={ghostBtn}>
                  💬 Messagerie
                </button>
                {chatId === j.requestId && <ServiceChat requestId={j.requestId} call={api} me="PARTNER" />}
              </>
            )}
            {j.quote && (
              <div className="p-2.5 rounded-xl border border-[#D4AF37]/40 space-y-1" data-testid="partner-quote-status">
                <p className="text-[11px] font-extrabold text-[#D4AF37]">
                  {j.quote.status === 'accepted' ? 'Devis accepté par le client' : j.quote.status === 'refused' ? 'Devis refusé par le client' : 'Devis envoyé : en attente de la réponse du client'}
                </p>
                <QuoteSummary quote={j.quote} />
              </div>
            )}
            {['ACCEPTED', 'EN_ROUTE', 'ARRIVED', 'IN_PROGRESS'].includes(j.status) && j.quote?.status !== 'accepted' && quoteFor?.id !== j.requestId && (
              <button type="button" data-testid="propose-quote" disabled={busyId === j.requestId} onClick={() => { setQuoteErr(null); setQuoteFor({ id: j.requestId, mode: 'propose' }); }} className={ghostBtn}>
                {j.quote ? 'Modifier mon devis' : 'Proposer un devis'}
              </button>
            )}
            {quoteFor?.id === j.requestId && quoteFor.mode === 'propose' && (
              <QuoteForm title="Mon devis" submitLabel="Envoyer le devis" busy={busyId === j.requestId} error={quoteErr} initial={j.quote || undefined} onSubmit={submitQuote} onCancel={() => setQuoteFor(null)} />
            )}
            {(j.needsQuote || j.quote) && j.quote?.status !== 'accepted' && nextStep[j.status] && (
              <p className="text-[10px] text-[#B8B3A5] light:text-[#756F66]" data-testid="quote-blocks">Le client doit d'abord accepter votre devis avant que vous puissiez continuer.</p>
            )}
            <div className="flex gap-2">
              {nextStep[j.status] && (
                <button type="button" disabled={busyId === j.requestId || ((j.needsQuote || Boolean(j.quote)) && j.quote?.status !== 'accepted')} onClick={() => act(j.requestId, nextStep[j.status].action)} className={`${goldBtn} flex-1`}>
                  {nextStep[j.status].label}
                </button>
              )}
              {['SENT', 'MATCHED', 'ACCEPTED'].includes(j.status) && (
                <button type="button" disabled={busyId === j.requestId} onClick={() => act(j.requestId, 'DECLINE')} className={ghostBtn}>
                  Me désister
                </button>
              )}
              {j.status === 'SENT' || j.status === 'MATCHED' ? (
                <button type="button" disabled={busyId === j.requestId} onClick={() => j.needsQuote ? (setQuoteErr(null), setQuoteFor({ id: j.requestId, mode: 'accept' })) : act(j.requestId, 'ACCEPT')} className={goldBtn}>
                  {j.needsQuote ? 'Accepter avec un devis' : 'Accepter'}
                </button>
              ) : null}
            </div>
            {quoteFor?.id === j.requestId && quoteFor.mode === 'accept' && (
              <QuoteForm title="Le client demande un devis : remplissez-le pour accepter" submitLabel="Envoyer et accepter" busy={busyId === j.requestId} error={quoteErr} onSubmit={submitQuote} onCancel={() => setQuoteFor(null)} />
            )}
          </div>
        ))}
      </Section>

      <Section title={`Nouvelles demandes dans mes services (${open.length})`}>
        {partner.availability !== 'AVAILABLE' && <Empty text="Passez « Disponible » pour recevoir des demandes en priorité." />}
        {open.length === 0 && <Empty text="Aucune demande pour le moment. Cette liste se met à jour toute seule." />}
        {[...open].sort((a, b) => Number(Boolean(b.chosenForMe)) - Number(Boolean(a.chosenForMe))).map(j => (
          <div key={j.requestId} className={`${card} space-y-2 ${j.chosenForMe ? 'border-[#D4AF37]' : ''}`}>
            {j.chosenForMe && j.choiceExpiresAt && (
              <div data-testid="chosen-for-me" className="p-2.5 rounded-xl bg-[#D4AF37]/10 border border-[#D4AF37]/40 space-y-2">
                <p className="text-xs font-extrabold text-[#D4AF37]">⭐ Un client vous a choisi</p>
                <ChoiceCountdown expiresAt={j.choiceExpiresAt} totalSec={600} label="pour répondre avant l'ouverture à tous" />
                <p className="text-[10px] text-[#B8B3A5] light:text-[#756F66]">Acceptez dans l'application : c'est ce qui active le suivi et la protection AfriSOS.</p>
                <div className="flex gap-2">
                  <button type="button" data-testid="refuse-choice" disabled={busyId === j.requestId} onClick={() => refuseChoice(j.requestId)} className={ghostBtn}>Refuser</button>
                  <button type="button" data-testid="open-chat" onClick={() => setChatId(chatId === j.requestId ? null : j.requestId)} className={ghostBtn}>💬 Écrire au client</button>
                </div>
                {chatId === j.requestId && <ServiceChat requestId={j.requestId} call={api} me="PARTNER" />}
              </div>
            )}
            <JobHead job={j} />
            {j.area && <p className="text-[11px] text-[#B8B3A5] light:text-[#756F66]">Secteur : {j.area}{typeof j.distanceKm === 'number' ? ` · à ${j.distanceKm} km de vous` : ''}</p>}
            {j.needsQuote && <p className="text-[11px] font-bold text-[#D4AF37]" data-testid="job-needs-quote">Le client demande un devis avant l'intervention.</p>}
            {quoteFor?.id === j.requestId && quoteFor.mode === 'accept' ? (
              <QuoteForm title="Votre devis" submitLabel="Envoyer et accepter" busy={busyId === j.requestId} error={quoteErr} onSubmit={submitQuote} onCancel={() => setQuoteFor(null)} />
            ) : (
              <button type="button" disabled={busyId === j.requestId} onClick={() => j.needsQuote ? (setQuoteErr(null), setQuoteFor({ id: j.requestId, mode: 'accept' })) : act(j.requestId, 'ACCEPT')} className={`${goldBtn} w-full`}>
                {j.needsQuote ? 'Accepter avec un devis' : 'Accepter cette demande'}
              </button>
            )}
          </div>
        ))}
      </Section>

      {past.length > 0 && (
        <Section title="Historique récent">
          {past.slice(0, 10).map(j => (
            <div key={j.requestId} className={`${card} space-y-1`}>
              <JobHead job={j} />
              {j.commission && (
                <p className="text-[11px] text-[#B8B3A5] light:text-[#756F66]">
                  Commission {j.commission.commissionXof.toLocaleString()} FCFA · net {j.commission.partnerNetXof.toLocaleString()} FCFA · {COMMISSION_LABELS[(j.commission as any).status] || ''}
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

const JobHead: React.FC<{ job: JobItem }> = ({ job }) => (
  <div className="flex items-start justify-between gap-2">
    <div className="min-w-0">
      <div className="flex items-center gap-1.5 text-xs font-black">
        <Wrench className="w-3.5 h-3.5 text-[#D4AF37]" />
        {PARTNER_CATEGORY_LABELS[job.category] || job.category}
        {job.urgency === 'HIGH' || job.urgency === 'CRITICAL' ? <span className="text-[9px] px-1.5 py-0.5 rounded bg-red-500/20 text-red-400">URGENT</span> : null}
      </div>
      {job.description && <p className="text-[11px] mt-0.5 break-words">{job.description}</p>}
    </div>
    <div className="text-right shrink-0">
      <span className="text-[11px] font-black text-[#D4AF37] block">{job.estimatedPrice ? `${job.estimatedPrice.toLocaleString()} FCFA` : 'Prix à convenir'}</span>
      <span className="text-[10px] text-[#B8B3A5] light:text-[#756F66]">{STATUS_LABELS[job.status] || job.status}</span>
    </div>
  </div>
);

// ---------------------------------------------------------------------------

const PlanTab: React.FC<{ partner: MyPartner; plans: PartnerPlan[]; periodDays: number; onChanged: () => void; onOpenWallet?: () => void }> = ({ partner, plans, periodDays, onChanged, onOpenWallet }) => {
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const subscribe = async (plan: PartnerPlan) => {
    if (!window.confirm(`Payer ${plan.priceXof.toLocaleString()} FCFA avec vos crédits AfriSOS pour l'offre ${plan.name} (${periodDays} jours) ?`)) return;
    setBusy(plan.id);
    setMsg(null);
    const d: any = await api('/api/partner/plan/subscribe', { method: 'POST', body: { planId: plan.id } });
    if (d.success) {
      setMsg({ ok: true, text: `Offre ${plan.name} activée.` });
      await onChanged();
    } else {
      setMsg({ ok: false, text: d.error || "Impossible d'activer l'offre." });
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
                {current && <span className="text-[9px] px-1.5 py-0.5 rounded bg-[#D4AF37] text-black">ACTUELLE</span>}
              </span>
              <span className="text-xs font-black text-[#D4AF37]">{p.priceXof === 0 ? 'Gratuit' : `${p.priceXof.toLocaleString()} FCFA / ${periodDays} j`}</span>
            </div>
            <ul className="text-[11px] space-y-0.5 text-[#B8B3A5] light:text-[#756F66]">
              <li>• Commission AfriSOS : {p.commissionRate} %</li>
              <li>• {p.maxActiveJobs === null ? 'Demandes acceptées en même temps : sans plafond fixe' : `Jusqu'à ${p.maxActiveJobs} demande(s) acceptée(s) en même temps`}</li>
              <li>• Jusqu'à {p.maxUnconfirmedJobs ?? 1} intervention(s) terminée(s) en attente de confirmation du client</li>
              {p.perks.map(x => (
                <li key={x}>• {x}</li>
              ))}
            </ul>
            {current && p.id !== 'BASIC' && partner.planExpiresAt && (
              <p className="text-[10px] text-[#B8B3A5] light:text-[#756F66]">Valable jusqu'au {new Date(partner.planExpiresAt).toLocaleDateString('fr-FR')}</p>
            )}
            {p.id !== 'BASIC' && (
              <button type="button" disabled={busy === p.id} onClick={() => subscribe(p)} className={`${goldBtn} w-full`}>
                {busy === p.id ? 'Paiement…' : current ? `Renouveler (+${periodDays} jours)` : `Choisir ${p.name}`}
              </button>
            )}
          </div>
        );
      })}
      {onOpenWallet && (
        <button type="button" onClick={onOpenWallet} className={`${ghostBtn} w-full flex items-center justify-center gap-1.5`}>
          <WalletIcon className="w-3.5 h-3.5" />
          Acheter des jetons
        </button>
      )}
      <p className="text-[10px] text-[#B8B3A5] light:text-[#756F66]">
        Si une offre payante expire, vous repassez automatiquement à l'offre Essentiel. La commission est calculée sur chaque intervention terminée.
      </p>
    </div>
  );
};

// ---------------------------------------------------------------------------

const StatsTab: React.FC = () => {
  const [stats, setStats] = useState<any | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    (async () => {
      const d: any = await api('/api/partner/stats');
      if (!alive) return;
      if (d.success) setStats(d.stats);
      else setErr(d.error || 'Impossible de charger vos chiffres.');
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
  const money = (n: number) => `${(Number(n) || 0).toLocaleString('fr-FR')} FCFA`;
  const tile = (label: string, value: string, hint?: string) => (
    <div className={`${card} space-y-0.5`}>
      <p className="text-[10px] font-bold uppercase tracking-wide text-[#B8B3A5] light:text-[#756F66]">{label}</p>
      <p className="text-base font-black text-[#D4AF37]">{value}</p>
      {hint && <p className="text-[10px] text-[#B8B3A5] light:text-[#756F66]">{hint}</p>}
    </div>
  );
  const crit: [string, string][] = [['punctuality', 'Ponctualité'], ['quality', 'Qualité du travail'], ['price', 'Prix'], ['courtesy', 'Courtoisie']];
  return (
    <div className="space-y-3" data-testid="partner-stats">
      <div className="grid grid-cols-2 gap-2">
        {tile('Interventions terminées', String(stats.completed), `${stats.last30} sur les 30 derniers jours`)}
        {tile('En cours', String(stats.inProgress))}
        {tile('Gains nets', money(stats.earnedNet), 'après commission AfriSOS')}
        {tile('Note moyenne', stats.reviewCount ? `${Number(stats.rating).toFixed(1)} / 5` : '—', `${stats.reviewCount} avis`)}
        {tile('Commissions payées', money(stats.commissionPaid))}
        {tile('Commissions en attente', money(stats.commissionPending), 'après confirmation du client')}
      </div>
      {stats.reviewCount > 0 && (
        <Section title="Vos notes par critère">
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
      <Section title="Derniers avis de vos clients">
        {(stats.reviews || []).length === 0 && <Empty text="Pas encore d'avis. Ils apparaîtront ici après vos premières interventions confirmées." />}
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
        setMsg({ ok: false, text: d.error || 'Impossible de charger votre profil.' });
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
      setMsg({ ok: false, text: 'Maximum 12 photos.' });
      return;
    }
    setMsg(null);
    setUploading(true);
    try {
      const r: any = PartnerSimulation.isActive()
        ? { success: true, mediaUrl: URL.createObjectURL(file) }
        : await MediaUploadService.uploadFile(file, 'partners/portfolio');
      if (r.success && r.mediaUrl) setPortfolio(p => [...p, { id: `p${Date.now().toString(36)}`, url: r.mediaUrl as string, caption: '' }]);
      else setMsg({ ok: false, text: r.error || "Échec de l'envoi de la photo." });
    } catch (e: any) {
      setMsg({ ok: false, text: e?.message || "Échec de l'envoi de la photo." });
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
      else setMsg({ ok: false, text: r.error || "Échec de l'envoi de la photo." });
    } catch (e: any) {
      setMsg({ ok: false, text: e?.message || "Échec de l'envoi de la photo." });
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
    setMsg(d.success ? { ok: true, text: 'Profil enregistré. Les clients le voient dans les résultats.' } : { ok: false, text: d.error || "Impossible d'enregistrer." });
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
        <p className="text-[10px] font-black uppercase tracking-wide text-[#D4AF37]">Votre fiche, telle que la voient les clients</p>
        <PartnerHero info={heroInfo} profile={current()} />
        <label className={`${ghostBtn} w-full flex items-center justify-center gap-1.5 cursor-pointer`}>
          <Upload className="w-3.5 h-3.5" />
          {uploading ? 'Envoi…' : photo ? 'Changer ma photo / mon logo' : 'Ajouter ma photo / mon logo'}
          <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" disabled={uploading} onChange={e => { changePhoto(e.target.files?.[0]); e.target.value = ''; }} />
        </label>
      </div>
      <div className={`${card} space-y-1`}>
        <div className="flex items-center justify-between text-xs font-black">
          <span>Profil complété</span>
          <span className="text-[#D4AF37]">{filled}/7</span>
        </div>
        <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
          <div className="h-full bg-[#D4AF37]" style={{ width: `${(filled / 7) * 100}%` }} />
        </div>
        <p className="text-[10px] text-[#B8B3A5] light:text-[#756F66]">Un profil complet avec au moins 3 photos de vos réalisations rassure les clients.</p>
      </div>

      {msg && (
        <div className={`p-3 rounded-xl text-xs flex gap-2 border ${msg.ok ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400' : 'bg-red-500/10 border-red-500/30 text-red-400'}`}>
          {msg.ok ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
          <span>{msg.text}</span>
        </div>
      )}

      {preview ? (
        <div className={`${card} space-y-3`}>
          <p className="text-[10px] font-black uppercase tracking-wide text-[#D4AF37]">Aperçu : ce que voit un client</p>
          <PartnerProfileCard profile={current()} hero={heroInfo} />
          <button type="button" onClick={() => setPreview(false)} className={`${ghostBtn} w-full`}>Revenir à la modification</button>
        </div>
      ) : (
        <>
          <Section title="Présentation">
            <input className={inputCls} placeholder="Votre phrase d'accroche (ex : Dépannage auto 24h/24 à Yopougon)" maxLength={80} value={tagline} onChange={e => setTagline(e.target.value)} />
            <textarea className={inputCls} rows={4} placeholder="Présentez-vous : expérience, méthode de travail, ce qui vous distingue…" maxLength={600} value={bio} onChange={e => setBio(e.target.value)} />
            <input className={inputCls} placeholder="Spécialités, séparées par des virgules (ex : Batterie, Démarrage, Freins)" value={specialties} onChange={e => setSpecialties(e.target.value)} />
            <input className={inputCls} placeholder="Horaires (ex : Lun-Sam 7h-20h, urgences 24h/24)" maxLength={120} value={hours} onChange={e => setHours(e.target.value)} />
            <input className={inputCls} placeholder="Zones couvertes (ex : Yopougon, Abobo, Cocody)" maxLength={120} value={zones} onChange={e => setZones(e.target.value)} />
          </Section>

          <Section title="Tarifs indicatifs">
            {prices.map((x, i) => (
              <div key={i} className="flex gap-2">
                <input className={inputCls} placeholder="Service (ex : Déplacement)" value={x.label} onChange={e => setPrices(p => p.map((y, j) => (j === i ? { ...y, label: e.target.value } : y)))} />
                <input className={`${inputCls} !w-28`} inputMode="numeric" placeholder="FCFA" value={x.price} onChange={e => setPrices(p => p.map((y, j) => (j === i ? { ...y, price: e.target.value.replace(/\D/g, '') } : y)))} />
                <button type="button" aria-label="Retirer" onClick={() => setPrices(p => p.filter((_, j) => j !== i))} className={ghostBtn}>✕</button>
              </div>
            ))}
            {prices.length < 10 && (
              <button type="button" onClick={() => setPrices(p => [...p, { label: '', price: '' }])} className={ghostBtn}>+ Ajouter un tarif</button>
            )}
            <p className="text-[10px] text-[#B8B3A5] light:text-[#756F66]">Laissez 0 ou vide pour « sur devis ».</p>
          </Section>

          <Section title={`Portfolio : vos réalisations (${portfolio.length}/12)`}>
            <div className="grid grid-cols-3 gap-2">
              {portfolio.map(ph => (
                <div key={ph.id} className="space-y-1">
                  <div className="relative aspect-square rounded-lg overflow-hidden bg-black/20">
                    <img src={ph.url} alt={ph.caption || 'Réalisation'} className="w-full h-full object-cover" />
                    <button type="button" aria-label="Retirer la photo" onClick={() => setPortfolio(p => p.filter(x => x.id !== ph.id))} className="absolute top-1 right-1 w-6 h-6 rounded-full bg-black/70 text-white text-[11px] cursor-pointer">✕</button>
                  </div>
                  <input className="w-full px-1.5 py-1 rounded-md bg-transparent border border-white/10 text-[10px]" placeholder="Légende" maxLength={120} value={ph.caption} onChange={e => setPortfolio(p => p.map(x => (x.id === ph.id ? { ...x, caption: e.target.value } : x)))} />
                </div>
              ))}
            </div>
            {portfolio.length < 12 && (
              <label className="flex items-center justify-center gap-2 p-3 rounded-xl border border-dashed border-[#D4AF37]/40 cursor-pointer text-xs font-bold">
                <Upload className="w-4 h-4 text-[#D4AF37]" />
                {uploading ? 'Envoi…' : 'Ajouter une photo'}
                <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" disabled={uploading} onChange={e => { addPhoto(e.target.files?.[0]); e.target.value = ''; }} />
              </label>
            )}
          </Section>

          <div className="flex gap-2">
            <button type="button" onClick={() => setPreview(true)} className={`${ghostBtn} flex-1`}>Voir comme un client</button>
            <button type="button" disabled={saving || uploading} onClick={save} className={`${goldBtn} flex-1`}>{saving ? 'Enregistrement…' : 'Enregistrer'}</button>
          </div>
        </>
      )}
    </div>
  );
};

// ---------------------------------------------------------------------------

/** Résumé en haut du tableau de bord + rappel pour compléter le profil. N'affiche rien si les données manquent. */
const PartnerSummary: React.FC<{ onOpenProfile: () => void }> = ({ onOpenProfile }) => {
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
  const money = (n: number) => `${(Number(n) || 0).toLocaleString('fr-FR')} FCFA`;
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
          <p className="text-xs font-black text-[#D4AF37]">Complétez votre profil ({filled}/7)</p>
          <p className="text-[11px] text-[#B8B3A5] light:text-[#756F66]">Une photo, une présentation et 3 réalisations rassurent les clients et vous valent plus de demandes. Touchez pour compléter.</p>
        </button>
      )}
      {stats && (
        <div className={`${card} grid grid-cols-4 gap-1`}>
          {cell('Gains nets', money(stats.earnedNet))}
          {cell('Interventions', String(stats.completed))}
          {cell('Note', stats.reviewCount ? Number(stats.rating).toFixed(1) : '—')}
          {cell('En cours', String(stats.inProgress))}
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

/** Guide de bienvenue en 5 points : on peut le suivre ou le passer, et le revoir quand on veut. */
const PartnerTour: React.FC<{ partnerId: string; simulated: boolean; simShow?: boolean; onGoTab: (t: 'jobs' | 'stats' | 'profile' | 'plan') => void }> = ({ partnerId, simulated, simShow, onGoTab }) => {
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
        Revoir le guide de bienvenue
      </button>
    );
  }
  const step = TOUR_STEPS[i];
  const last = i === TOUR_STEPS.length - 1;
  return (
    <div data-testid="partner-tour" className="fixed inset-0 z-[150] bg-black/70 backdrop-blur-lg flex items-end sm:items-center justify-center p-4" role="dialog" aria-modal="true">
      <div className="w-full max-w-md rounded-3xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-[#D4AF37]/50 p-5 space-y-3 text-[#F5F1E6] light:text-[#2D2821]">
        <p className="text-[10px] font-black uppercase tracking-wide text-[#D4AF37]">{i === 0 ? 'Bienvenue chez AfriSOS, partenaire !' : 'Guide de bienvenue'} · {i + 1}/{TOUR_STEPS.length}</p>
        <h3 className="text-base font-black">{step.title}</h3>
        <p className="text-xs leading-relaxed">{step.text}</p>
        <div className="flex gap-1.5 justify-center">
          {TOUR_STEPS.map((_, k) => (
            <span key={k} className={`h-1.5 rounded-full ${k === i ? 'w-5 bg-[#D4AF37]' : 'w-1.5 bg-white/20'}`} />
          ))}
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={close} className={`${ghostBtn} flex-1`}>Passer</button>
          <button
            type="button"
            onClick={() => {
              if (step.tab) onGoTab(step.tab);
              if (last) close();
              else setI(i + 1);
            }}
            className={`${goldBtn} flex-1`}
          >
            {last ? 'Terminer' : 'Suivant'}
          </button>
        </div>
      </div>
    </div>
  );
};
