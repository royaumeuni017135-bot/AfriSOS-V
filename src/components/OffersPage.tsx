import React, { useState } from 'react';
import { Car, Shield, Store, ShieldCheck, Users, User, Building2, Route, HeartPulse, GraduationCap, Gift, Home, Crown } from 'lucide-react';
import { SubscriptionPlansModal } from './SubscriptionPlansModal';
import { SecurityPackModal } from './SecurityPackModal';
import { FamilyPlansModal } from './Family/FamilyPlansModal';
import { OfferConfirmModal } from './OfferConfirmModal';
import { PageHeader } from './Navigation/PageHeader';
import { ManageSubscriptionsPage } from './ManageSubscriptionsPage';
import { useModuleRegistry } from '../context/ModuleRegistryContext';
import { SubscriptionPlanId } from '../types';

export type RayonId = 'me' | 'family' | 'biz';

export const RAYONS: { id: RayonId; label: string; Icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'me', label: 'Pour moi', Icon: User },
  { id: 'family', label: 'Ma famille', Icon: Users },
  { id: 'biz', label: 'Mon entreprise', Icon: Building2 },
];

export const RAYON_MODULE_IDS: Record<RayonId, string> = {
  me: 'offers_rayon_me',
  family: 'offers_rayon_family',
  biz: 'offers_rayon_biz'
};

type OfferAction = 'packs' | 'gift' | 'plans' | 'family' | 'none';

interface OfferDef {
  id: string;
  /** Module du registre : le fondateur peut l'activer, le mettre « bientôt », en maintenance ou le masquer. */
  moduleId: string;
  rayon: RayonId;
  title: string;
  price: string;
  text: string;
  Icon: React.ComponentType<{ className?: string }>;
  action: OfferAction;
  buyLabel: string;
  /** Offre pas encore vendable : toujours affichée comme « bientôt ». */
  upcoming?: boolean;
  /** Avantages réels, montrés dans un pop-up avant d'aller plus loin. */
  benefits?: string[];
}

export const OFFER_DEFS: OfferDef[] = [
  { id: 'security_pack', moduleId: 'security_pack', rayon: 'me', title: 'Pack Sécurité', price: 'Dès 1 100 FCFA', Icon: ShieldCheck, action: 'packs', buyLabel: 'Acheter',
    text: 'Plus de SOS par jour, SMS automatiques et plus de contacts de confiance prévenus. Tu peux aussi créer ton pack SMS sur mesure.',
    benefits: ['Plus d\'alertes SOS par jour', 'SMS automatiques vers tes contacts de confiance vérifiés', 'Plus de contacts de confiance prévenus', 'Pack SMS sur mesure possible'] },
  { id: 'gift_pack', moduleId: 'offer_gift_pack', rayon: 'me', title: 'Offrir un Pack Sécurité', price: 'Dès 1 100 FCFA', Icon: Gift, action: 'gift', buyLabel: 'Offrir',
    text: 'Offre un Pack Sécurité à un proche : il le reçoit directement sur son compte AfriSOS.',
    benefits: ['Ton proche reçoit le pack directement sur son compte AfriSOS', 'Tu donnes son e-mail ou son numéro (il doit avoir un compte)', 'Mêmes avantages qu\'un Pack Sécurité acheté pour soi'] },
  { id: 'sentinel_pass', moduleId: 'offer_sentinel_pass', rayon: 'me', title: 'Pass Sentinelle & Privilèges', price: '3 200 FCFA / 30 jours', Icon: Shield, action: 'plans', buyLabel: 'Acheter',
    text: 'Les avantages Sentinelle pendant 30 jours.',
    benefits: ['Badge « Sentinelle Pass » sur ton profil', 'Carte numérique avec QR code', 'Tes signalements sont mis en avant'] },
  { id: 'pass_trajet', moduleId: 'offer_pass_trajet', rayon: 'me', title: 'Pass Trajet / Taxi', price: 'Bientôt', Icon: Route, action: 'none', buyLabel: '', upcoming: true,
    text: '1 à 7 jours : lien de suivi prolongé et alerte si tu n\'arrives pas à l\'heure.' },
  { id: 'pack_etudiant', moduleId: 'offer_pack_etudiant', rayon: 'me', title: 'Pack Étudiant', price: 'Bientôt', Icon: GraduationCap, action: 'none', buyLabel: '', upcoming: true,
    text: 'Prix réduit, par trimestre, pour les étudiants.' },

  { id: 'family', moduleId: 'offer_family', rayon: 'family', title: 'Family (Plus, Pro, Max)', price: 'Dès 1 600 FCFA / mois', Icon: Users, action: 'family', buyLabel: 'Acheter',
    text: 'Protège toute ta famille : de 5 à 15 membres selon le plan, avec une réduction pour un paiement à l\'année.',
    benefits: ['Protège toute ta famille : de 5 à 15 membres selon le plan', 'Réduction si tu paies à l\'année'] },
  { id: 'pack_famille_securite', moduleId: 'offer_pack_famille_securite', rayon: 'family', title: 'Pack Famille Sécurité', price: 'Bientôt', Icon: Home, action: 'none', buyLabel: '', upcoming: true,
    text: 'Un seul paiement couvre toi et 3 à 5 proches.' },
  { id: 'pack_aines', moduleId: 'offer_pack_aines', rayon: 'family', title: 'Pack Aînés / Parents', price: 'Bientôt', Icon: HeartPulse, action: 'none', buyLabel: '', upcoming: true,
    text: 'Alerte si un parent ne donne plus signe de vie.' },

  { id: 'chauffeur', moduleId: 'offer_chauffeur', rayon: 'biz', title: 'Chauffeur Premium', price: '3 200 FCFA / mois', Icon: Car, action: 'plans', buyLabel: 'Acheter',
    text: 'Alertes avancées en temps réel, zones à risque et contournements, SOS spécifique conducteurs.',
    benefits: ['Alertes avancées en temps réel', 'Zones à risque et contournements', 'SOS spécifique pour les conducteurs'] },
  { id: 'pro', moduleId: 'offer_pro', rayon: 'biz', title: 'Compte Pro & Indépendant', price: '10 500 FCFA / mois', Icon: Shield, action: 'plans', buyLabel: 'Acheter',
    text: 'Outils professionnels et analytiques avancés, rapports de sécurité géolocalisés détaillés.',
    benefits: ['Outils professionnels et analytiques avancés', 'Rapports de sécurité géolocalisés détaillés'] },
  { id: 'ultra', moduleId: 'offer_ultra', rayon: 'biz', title: 'Offre Ultra (Flottes)', price: '47 300 FCFA / mois', Icon: Store, action: 'plans', buyLabel: 'Acheter',
    text: 'Gestion multi-utilisateurs et flottes de véhicules pour compagnies de transport et sécurité.',
    benefits: ['Gestion multi-utilisateurs (jusqu\'à 30 membres)', 'Gestion de flottes et véhicules', 'Rayon d\'alerte étendu et export CSV'] },
  { id: 'pack_communaute', moduleId: 'offer_pack_communaute', rayon: 'biz', title: 'Pack Quartier / École / Association', price: 'Bientôt', Icon: Users, action: 'none', buyLabel: '', upcoming: true,
    text: 'Une alerte pour tout un groupe : habitants, élèves ou membres.' },
];

/** Accès à chaque rayon selon le registre de modules (actif / bientôt / maintenance / masqué). */
export function useRayonAccess() {
  const { getModuleStatus, isSuperFounder } = useModuleRegistry();
  const statusOf = (id: RayonId): string => getModuleStatus(RAYON_MODULE_IDS[id]) || 'ACTIVE';
  const isShown = (id: RayonId): boolean => {
    const st = statusOf(id);
    return isSuperFounder || (st !== 'HIDDEN' && st !== 'INACTIVE');
  };
  /** 'open' = contenu réel ; sinon message à afficher à la place. */
  const stateOf = (id: RayonId): 'open' | 'soon' | 'maintenance' => {
    if (isSuperFounder) return 'open';
    const st = statusOf(id);
    return st === 'COMING_SOON' ? 'soon' : st === 'MAINTENANCE' ? 'maintenance' : 'open';
  };
  const visibleRayons = RAYONS.filter(r => isShown(r.id));
  return { visibleRayons, stateOf };
}

export const RayonNotice: React.FC<{ state: 'soon' | 'maintenance' }> = ({ state }) => (
  <div className="p-4 rounded-2xl bg-white/5 light:bg-[#F7F4EC] border border-[#D4AF37]/30 text-center text-sm text-gray-300 light:text-[#171513]">
    {state === 'soon' ? '🚀 Ce rayon arrive bientôt.' : '🛠️ Ce rayon est en maintenance. Reviens dans un instant.'}
  </div>
);

const CARD = 'p-4 rounded-2xl bg-gradient-to-r from-[#1F190B] to-[#0E0E0E] light:from-[#FFFDF8] light:to-[#F7F4EC] border border-[#D4AF37]/50 light:border-[#D4AF37]/40 space-y-2.5';
const BTN = 'w-full min-h-[48px] py-3 px-4 rounded-xl bg-gradient-to-r from-[#E6C65A] via-[#D4AF37] to-[#C59F2D] text-[#050505] font-black text-sm flex items-center justify-center gap-2 shadow hover:brightness-105 active:scale-[0.98] transition-all cursor-pointer';

/** Offres d'un rayon. Chaque offre a son propre module : actif, bientôt, maintenance ou masqué. */
export const RayonOffers: React.FC<{ rayon: RayonId; onOpenFamily?: () => void }> = ({ rayon }) => {
  const { getModuleStatus, isModuleCitizenVisible, isSuperFounder } = useModuleRegistry();
  const [showPlans, setShowPlans] = useState(false);
  const [plansInitialPlanId, setPlansInitialPlanId] = useState<SubscriptionPlanId | null>(null);
  const [plansInitialFocus, setPlansInitialFocus] = useState<'sentinel_pass' | 'plans' | null>(null);
  const [showFamilyPlans, setShowFamilyPlans] = useState(false);
  const [showPacks, setShowPacks] = useState(false);
  const [giftMode, setGiftMode] = useState(false);
  const [infoOffer, setInfoOffer] = useState<OfferDef | null>(null);

  const stateFor = (o: OfferDef): 'open' | 'soon' | 'maintenance' | 'hidden' => {
    const raw = getModuleStatus(o.moduleId);
    // Le Pack Sécurité garde sa règle historique (bientôt + non visible aux citoyens par défaut).
    if (o.id === 'security_pack') {
      const st = raw || 'COMING_SOON';
      if (st === 'INACTIVE') return 'hidden';
      if (!isSuperFounder && (st === 'HIDDEN' || !isModuleCitizenVisible('security_pack'))) return 'hidden';
      if (isSuperFounder) return 'open';
      return st === 'COMING_SOON' ? 'soon' : st === 'MAINTENANCE' ? 'maintenance' : 'open';
    }
    // Le Pass Sentinelle reste verrouillé tant que le module Sentinelle n'est pas ouvert (sauf fondateur).
    if (o.id === 'sentinel_pass' && !isSuperFounder && getModuleStatus('sentinel') !== 'ACTIVE') return 'soon';
    const st = raw || (o.upcoming ? 'COMING_SOON' : 'ACTIVE');
    if (st === 'HIDDEN' || st === 'INACTIVE') return isSuperFounder ? (o.upcoming ? 'soon' : 'open') : 'hidden';
    if (o.upcoming) return 'soon';
    if (isSuperFounder) return 'open';
    return st === 'COMING_SOON' ? 'soon' : st === 'MAINTENANCE' ? 'maintenance' : 'open';
  };

  const onBuy = (o: OfferDef) => {
    if (o.action === 'packs') { setGiftMode(false); setShowPacks(true); }
    else if (o.action === 'gift') { setGiftMode(true); setShowPacks(true); }
    else if (o.action === 'plans') {
      if (o.id === 'sentinel_pass') {
        setPlansInitialPlanId(null);
        setPlansInitialFocus('sentinel_pass');
      } else {
        const mappedPlan: SubscriptionPlanId | null =
          o.id === 'chauffeur' ? 'PREMIUM_CHAUFFEUR'
          : o.id === 'pro' ? 'PRO'
          : o.id === 'ultra' ? 'ENTERPRISE'
          : null;
        setPlansInitialPlanId(mappedPlan);
        setPlansInitialFocus('plans');
      }
      setShowPlans(true);
    }
    else if (o.action === 'family') {
      setShowFamilyPlans(true);
    }
  };

  return (
    <>
      <div className="space-y-3">
        {OFFER_DEFS.filter(o => o.rayon === rayon).map(o => {
          const st = stateFor(o);
          if (st === 'hidden') return null;
          if (st !== 'open') {
            return (
              <div key={o.id} className="p-4 rounded-2xl bg-[#141414] light:bg-[#F7F4EC] border border-dashed border-[#D4AF37]/40 light:border-[#D4AF37]/50 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-[#E6C75A] light:text-[#A98720] flex items-center gap-1.5">
                    <o.Icon className="w-5 h-5 text-[#D4AF37] light:text-[#A98720]" /> {o.title}
                  </span>
                  <span className="text-xs px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-400 light:text-amber-800 font-mono font-bold border border-amber-500/30 shrink-0">
                    {st === 'maintenance' ? '🛠️ Maintenance' : '🚀 Bientôt'}
                  </span>
                </div>
                <p className="text-sm text-gray-300 light:text-[#171513]">{o.text}</p>
              </div>
            );
          }
          return (
            <div key={o.id} className={CARD}>
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="text-sm font-bold text-[#D4AF37] light:text-[#A98720] flex items-center gap-1.5">
                  <o.Icon className="w-5 h-5" /> {o.title}
                </span>
                <span className="text-xs px-2 py-0.5 rounded-full bg-[#D4AF37]/20 text-[#D4AF37] light:text-[#A98720] font-bold border border-[#D4AF37]/30 font-mono">
                  {o.price}
                </span>
              </div>
              <p className="text-sm text-gray-300 light:text-[#171513]">{o.text}</p>
              {o.action !== 'none' && (
                <button type="button" onClick={() => (o.benefits?.length ? setInfoOffer(o) : onBuy(o))} className={BTN} data-testid={`offer-open-${o.id}`}>
                  {o.action === 'gift' ? <Gift className="w-4 h-4" /> : null}
                  {o.buyLabel}
                </button>
              )}
            </div>
          );
        })}
      </div>

      <OfferConfirmModal
        isOpen={!!infoOffer}
        heading="Avantages"
        title={infoOffer?.title || ''}
        priceLabel={infoOffer?.price || ''}
        features={infoOffer?.benefits || []}
        footerNote="Tu verras le récapitulatif et le prix final avant de payer."
        confirmLabel={infoOffer?.action === 'gift' ? 'Continuer pour offrir' : 'Continuer'}
        onConfirm={() => { const o = infoOffer; setInfoOffer(null); if (o) onBuy(o); }}
        onClose={() => setInfoOffer(null)}
      />
      <SubscriptionPlansModal
        isOpen={showPlans}
        initialPlanId={plansInitialPlanId}
        initialFocus={plansInitialFocus}
        onClose={() => { setShowPlans(false); setPlansInitialPlanId(null); setPlansInitialFocus(null); }}
      />
      <FamilyPlansModal isOpen={showFamilyPlans} onClose={() => setShowFamilyPlans(false)} />
      <SecurityPackModal
        key={giftMode ? 'gift' : 'buy'}
        isOpen={showPacks}
        onClose={() => setShowPacks(false)}
        startAsGift={giftMode}
      />
    </>
  );
};

interface OffersPageProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenFamily?: () => void;
}

/** Page plein écran « Toutes les offres », groupée par rayon. */
export const OffersPage: React.FC<OffersPageProps> = ({ isOpen, onClose, onOpenFamily }) => {
  const [rayon, setRayon] = useState<RayonId>('me');
  const [showManage, setShowManage] = useState(false);
  const { visibleRayons, stateOf } = useRayonAccess();

  if (!isOpen) return null;

  const activeRayon: RayonId = visibleRayons.some(r => r.id === rayon) ? rayon : (visibleRayons[0]?.id ?? rayon);
  const rayonState = visibleRayons.length ? stateOf(activeRayon) : 'maintenance';

  return (
    <div data-desktop-overlay="true" className="fixed inset-0 z-50 bg-[#0A0A0A] light:bg-[#FFFDF8] text-[#171513] dark:text-white overflow-y-auto font-sans animate-in fade-in">
      <PageHeader
        title="Offres & abonnements"
        subtitle="Tarifs officiels AfriSOS en FCFA, frais inclus"
        icon={Crown}
        onBack={onClose}
        className="mx-0"
      />

      <main className="max-w-lg mx-auto p-4 pb-10 space-y-4">
        <div role="tablist" aria-label="Rayons d'offres" className="grid grid-cols-3 gap-1.5 p-1 rounded-2xl bg-white/5 light:bg-[#F2ECE0] border border-white/10 light:border-[#E5E0D5]">
          {visibleRayons.map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={activeRayon === id}
              onClick={() => setRayon(id)}
              className={`min-h-[46px] px-1.5 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1 transition-all cursor-pointer ${activeRayon === id ? 'bg-[#D4AF37] text-[#050505] shadow' : 'text-gray-300 light:text-[#57524D] hover:bg-white/10'}`}
            >
              <Icon className="w-4 h-4 shrink-0" /> <span className="truncate">{label}</span>
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setShowManage(true)}
          data-testid="manage-subscriptions-btn"
          className="w-full min-h-[48px] rounded-2xl border border-[#D4AF37]/60 text-[#D4AF37] light:text-[#A98720] text-sm font-extrabold cursor-pointer hover:bg-[#D4AF37]/10"
        >
          Gérer mes abonnements
        </button>

        {rayonState !== 'open' ? <RayonNotice state={rayonState} /> : <RayonOffers rayon={activeRayon} onOpenFamily={() => { onClose(); onOpenFamily?.(); }} />}
      </main>

      <ManageSubscriptionsPage isOpen={showManage} onClose={() => setShowManage(false)} onOpenFamily={() => { setShowManage(false); onClose(); onOpenFamily?.(); }} />
    </div>
  );
};
