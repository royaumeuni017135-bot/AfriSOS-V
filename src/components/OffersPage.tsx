import React, { useEffect, useMemo, useState } from 'react';
import { useLaunchPricing } from '../hooks/useLaunchPricing';
import { Car, Shield, Store, ShieldCheck, Users, User, Building2, Route, HeartPulse, GraduationCap, Gift, Home, Crown, Check } from 'lucide-react';
import { SubscriptionPlansModal } from './SubscriptionPlansModal';
import { SecurityPackModal } from './SecurityPackModal';
import { FamilyPlansModal } from './Family/FamilyPlansModal';
import { TripPassModal } from './TripPassModal';
import { AinesModal } from './Family/AinesModal';
import { TRIP_PASS_OPTIONS } from '../config/tripPass';
import { priceWithFees as tripPriceWithFees } from '../config/securityPacks';
import { OfferConfirmModal } from './OfferConfirmModal';
import { PageHeader } from './Navigation/PageHeader';
import { ManageSubscriptionsPage } from './ManageSubscriptionsPage';
import { useModuleRegistry } from '../context/ModuleRegistryContext';
import { SubscriptionPlanId } from '../types';
import { BUSINESS_PLANS, formatXof } from '../config/businessPlans';
import { PLAN_LIMITS } from '../shared/proLimits';
import { SENTINEL_PASS_CONFIG } from '../config/sentinelPass';
import { FAMILY_PLANS, FamilyPlanInfo, subscribeFamilyPlans } from '../config/familyPlans';
import { DEFAULT_SECURITY_PACKS, priceWithFees } from '../config/securityPacks';
import { PackModal, PacksManager, useShopPacks } from './Views/ShopPacks';
import { packVisibleToCitizen } from '../config/shopPacks';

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

type OfferAction = 'packs' | 'gift' | 'plans' | 'family' | 'trip_pass' | 'aines' | 'shop_pack' | 'none';

export interface OfferDef {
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
  /** Avantages réels, montrés sur la carte et au complet dans le pop-up avant d'aller plus loin. */
  benefits?: string[];
}

const MIN_ACTIVE_PACK_PRICE = Math.min(
  ...DEFAULT_SECURITY_PACKS.filter((p) => p.active !== false).map((p) => priceWithFees(p.priceXof))
);

export function buildOfferDefs(
  familyPlans: Record<'FREE' | 'PLUS' | 'PRO' | 'MAX', FamilyPlanInfo> = FAMILY_PLANS
): OfferDef[] {
  const paidFamily = (['PLUS', 'PRO', 'MAX'] as const).map((k) => familyPlans[k] || FAMILY_PLANS[k]);
  const minFamilyMonthly = Math.min(...paidFamily.map((p) => priceWithFees(p.priceMonthlyXof)));
  const minFamilyMembers = Math.min(...paidFamily.map((p) => p.maxMembers));
  const maxFamilyMembers = Math.max(...paidFamily.map((p) => p.maxMembers));

  const chauffeurPlan = BUSINESS_PLANS.PREMIUM_CHAUFFEUR;
  const proPlan = BUSINESS_PLANS.PRO;
  const ultraPlan = BUSINESS_PLANS.ENTERPRISE;
  const communautePlan = BUSINESS_PLANS.COMMUNAUTE;

  return [
    {
      id: 'security_pack',
      moduleId: 'security_pack',
      rayon: 'me',
      title: 'Pack Sécurité',
      price: `Dès ${formatXof(MIN_ACTIVE_PACK_PRICE)}`,
      Icon: ShieldCheck,
      action: 'packs',
      buyLabel: 'Acheter',
      text: 'Plus d\'alertes SOS/jour, SMS automatiques vers 5 contacts vérifiés et packs sur mesure (10 à 10 000 SMS).',
      benefits: [
        'Jusqu\'à 5 à 12 alertes SOS par jour selon le pack (vs 2 en gratuit)',
        'Jusqu\'à 5 contacts de confiance prévenus automatiquement par SMS (vs 3)',
        'De 30 à 560 SMS serveur inclus selon la durée (7 j, 30 j, 90 j ou 365 j)',
        'Pack SMS sur mesure : choisis de 10 à 10 000 SMS et la durée (1 à 365 j)',
        'Remise volume sur le sur mesure (-20 % dès 5 000 F, -33 % dès 10 000 F)',
        'Prolongation cumulative avant expiration sans perdre tes jours restants'
      ]
    },
    {
      id: 'gift_pack',
      moduleId: 'offer_gift_pack',
      rayon: 'me',
      title: 'Offrir un Pack Sécurité',
      price: `Dès ${formatXof(MIN_ACTIVE_PACK_PRICE)}`,
      Icon: Gift,
      action: 'gift',
      buyLabel: 'Offrir',
      text: 'Offre un Pack Sécurité à un proche : activation automatique sur son compte AfriSOS dès le paiement.',
      benefits: [
        'Ton proche reçoit le Pack Sécurité directement sur son compte AfriSOS',
        'Envoi simple avec son adresse e-mail ou son numéro de téléphone',
        'Mêmes avantages complets : SOS/jour augmentés, 5 contacts et quota SMS inclus',
        'Activation automatique dès confirmation du paiement Mobile Money'
      ]
    },
    {
      id: 'sentinel_pass',
      moduleId: 'offer_sentinel_pass',
      rayon: 'me',
      title: SENTINEL_PASS_CONFIG.name,
      price: `${formatXof(priceWithFees(SENTINEL_PASS_CONFIG.priceXof))} / ${SENTINEL_PASS_CONFIG.durationDays} jours`,
      Icon: Shield,
      action: 'plans',
      buyLabel: 'Acheter',
      text: 'Carte QR vérifiée, badge Sentinelle Pass et mise en avant de tes signalements.',
      benefits: [...SENTINEL_PASS_CONFIG.features]
    },
    {
      id: 'pass_trajet',
      moduleId: 'offer_pass_trajet',
      rayon: 'me',
      title: 'Pass Trajet / Taxi',
      price: `Dès ${tripPriceWithFees(TRIP_PASS_OPTIONS[0].netXof).toLocaleString('fr-FR')} FCFA`,
      Icon: Route,
      action: 'trip_pass',
      buyLabel: 'Acheter',
      text: 'Trajet suivi jusqu\'à 72 h et alerte à tes proches si tu n\'arrives pas à l\'heure.',
      benefits: [
        'Suivi de ton trajet jusqu\'à 72 h (au lieu de 12 h)',
        'Si tu n\'es pas arrivé(e) à l\'heure prévue (+15 min), tes proches choisis sont prévenus',
        'Marche avec le partage de trajet de ton Cercle familial',
        'Aucune position envoyée : seulement « pas arrivé(e) »'
      ]
    },
    {
      id: 'pack_etudiant',
      moduleId: 'offer_pack_etudiant',
      rayon: 'me',
      title: 'Pack Étudiant',
      price: 'Bientôt',
      Icon: GraduationCap,
      action: 'shop_pack',
      buyLabel: 'Voir le pack',
      text: 'Rentre tranquille le soir : ton trajet est suivi et tes proches sont prévenus si tu n\'arrives pas.'
    },

    {
      id: 'family',
      moduleId: 'offer_family',
      rayon: 'family',
      title: 'Family (Plus, Pro, Max)',
      price: `Dès ${formatXof(minFamilyMonthly)} / mois`,
      Icon: Users,
      action: 'family',
      buyLabel: 'Acheter',
      text: `Protège ta famille (${minFamilyMembers} à ${maxFamilyMembers} membres) : SOS partagé, position d'urgence, suivi de trajet et journal du cercle.`,
      benefits: [
        ...paidFamily.map(
          (p) => `${p.name} : jusqu'à ${p.maxMembers} membres (${formatXof(priceWithFees(p.priceMonthlyXof))}/mois ou ${formatXof(priceWithFees(p.priceYearlyXof))}/an)`
        ),
        'Alerte SOS instantanée partagée avec toute la famille',
        'Dernière position d\'urgence visible par tes proches lors d\'un SOS',
        'Partage de trajet en direct et alerte automatique en cas d\'arrêt prolongé',
        'Journal d\'activité du cercle familial en temps réel et réduction à l\'année'
      ]
    },
    {
      id: 'pack_famille_securite',
      moduleId: 'offer_pack_famille_securite',
      rayon: 'family',
      title: 'Pack Famille Sécurité',
      price: 'Bientôt',
      Icon: Home,
      action: 'none',
      buyLabel: '',
      upcoming: true,
      text: 'Un seul paiement couvre toi et 3 à 5 proches.'
    },
    {
      id: 'pack_aines',
      moduleId: 'offer_pack_aines',
      rayon: 'family',
      title: 'Pack Aînés / Parents',
      price: `${tripPriceWithFees(1500).toLocaleString('fr-FR')} FCFA / 30 jours`,
      Icon: HeartPulse,
      action: 'aines',
      buyLabel: 'Acheter',
      text: 'Un « Je vais bien » par jour : ta famille est prévenue si ton parent ne répond pas.',
      benefits: [
        'Ton parent appuie chaque jour sur « Je vais bien »',
        "S'il n'a pas répondu 2 h après son heure limite, ta famille est prévenue (une fois par jour)",
        "Il accepte le suivi lui-même et peut l'arrêter quand il veut",
        "Aucune position n'est envoyée"
      ]
    },

    {
      id: 'chauffeur',
      moduleId: 'offer_chauffeur',
      rayon: 'biz',
      title: chauffeurPlan.name,
      price: `${formatXof(priceWithFees(chauffeurPlan.priceMonthlyXof))} / mois`,
      Icon: Car,
      action: 'plans',
      buyLabel: 'Acheter',
      text: `Chauffeurs VTC, taxis & indépendants : ${PLAN_LIMITS.PREMIUM_CHAUFFEUR.maxVehicles} véhicules, rayon ${PLAN_LIMITS.PREMIUM_CHAUFFEUR.alertRadiusKm} km, zones à risque, SOS Flotte et badge Vérifié.`,
      benefits: [
        ...chauffeurPlan.features,
        `Tarif annuel avantageux : ${formatXof(priceWithFees(chauffeurPlan.priceYearlyXof))} / an (2 mois offerts)`
      ]
    },
    {
      id: 'pro',
      moduleId: 'offer_pro',
      rayon: 'biz',
      title: 'Compte Pro & Indépendant',
      price: `${formatXof(priceWithFees(proPlan.priceMonthlyXof))} / mois`,
      Icon: Shield,
      action: 'plans',
      buyLabel: 'Acheter',
      text: `Espace complet : ${PLAN_LIMITS.PRO.maxMembers} membres, ${PLAN_LIMITS.PRO.maxFleets} flottes, ${PLAN_LIMITS.PRO.maxVehicles} véhicules, carte en direct, SOS (${PLAN_LIMITS.PRO.alertRadiusKm} km), messagerie et badge Pro Vérifié.`,
      benefits: [
        ...proPlan.features,
        `Tarif annuel avantageux : ${formatXof(priceWithFees(proPlan.priceYearlyXof))} / an (2 mois offerts)`
      ]
    },
    {
      id: 'ultra',
      moduleId: 'offer_ultra',
      rayon: 'biz',
      title: 'Offre Ultra (Flottes)',
      price: `${formatXof(priceWithFees(ultraPlan.priceMonthlyXof))} / mois`,
      Icon: Store,
      action: 'plans',
      buyLabel: 'Acheter',
      text: `Supervision grande échelle : ${PLAN_LIMITS.ENTERPRISE.maxMembers} membres, ${PLAN_LIMITS.ENTERPRISE.maxFleets} flottes, ${PLAN_LIMITS.ENTERPRISE.maxVehicles} véhicules, rayon ${PLAN_LIMITS.ENTERPRISE.alertRadiusKm} km, export CSV et badge Certifié.`,
      benefits: [
        ...ultraPlan.features,
        `Tarif annuel avantageux : ${formatXof(priceWithFees(ultraPlan.priceYearlyXof))} / an (2 mois offerts)`
      ]
    },
    {
      id: 'pack_communaute',
      moduleId: 'offer_pack_communaute',
      rayon: 'biz',
      title: 'Pack Quartier / École / Association',
      price: `${formatXof(priceWithFees(communautePlan.priceMonthlyXof))} / mois`,
      Icon: Users,
      action: 'plans',
      buyLabel: 'Choisir',
      text: 'Une alerte pour tout un groupe : habitants, élèves ou adhérents.',
      benefits: [
        ...communautePlan.features,
        `Tarif annuel avantageux : ${formatXof(priceWithFees(communautePlan.priceYearlyXof))} / an (2 mois offerts)`
      ]
    },
  ];
}

export const OFFER_DEFS: OfferDef[] = buildOfferDefs();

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

const CARD = 'p-4 rounded-2xl bg-gradient-to-r from-[#1F190B] to-[#0E0E0E] light:from-[#FFFDF8] light:to-[#F7F4EC] border border-[#D4AF37]/50 light:border-[#D4AF37]/40 space-y-3';
const BTN = 'w-full min-h-[48px] py-3 px-4 rounded-xl bg-gradient-to-r from-[#E6C65A] via-[#D4AF37] to-[#C59F2D] text-[#050505] font-black text-sm flex items-center justify-center gap-2 shadow hover:brightness-105 active:scale-[0.98] transition-all cursor-pointer';

/** Offres d'un rayon. Chaque offre a son propre module : actif, bientôt, maintenance ou masqué. */
export const RayonOffers: React.FC<{ rayon: RayonId; onOpenFamily?: () => void }> = ({ rayon }) => {
  const launchOffers = useLaunchPricing();
  const { getModuleStatus, isModuleCitizenVisible, isSuperFounder } = useModuleRegistry();
  const [familyPlans, setFamilyPlans] = useState<Record<'FREE' | 'PLUS' | 'PRO' | 'MAX', FamilyPlanInfo>>(FAMILY_PLANS);
  const [showPlans, setShowPlans] = useState(false);
  const [plansInitialPlanId, setPlansInitialPlanId] = useState<SubscriptionPlanId | null>(null);
  const [plansInitialFocus, setPlansInitialFocus] = useState<'sentinel_pass' | 'plans' | null>(null);
  const [showFamilyPlans, setShowFamilyPlans] = useState(false);
  const [showTripPass, setShowTripPass] = useState(false);
  const [showAines, setShowAines] = useState(false);
  const [showPacks, setShowPacks] = useState(false);
  const [giftMode, setGiftMode] = useState(false);
  const [infoOffer, setInfoOffer] = useState<OfferDef | null>(null);
  const { packs: shopPacks, save: saveShopPacks } = useShopPacks();
  const [packsMgrOpen, setPacksMgrOpen] = useState(false);
  const [openShopPack, setOpenShopPack] = useState<ReturnType<typeof useShopPacks>['packs'][number] | null>(null);
  const shopPackOf = (o: OfferDef) => (o.action === 'shop_pack' ? shopPacks.find((x) => x.id === o.id) : undefined);

  useEffect(() => {
    const unsub = subscribeFamilyPlans((plans) => {
      setFamilyPlans(plans);
    });
    return () => unsub();
  }, []);

  // Les packs de la boutique (hors Pack Étudiant, déjà décrit plus haut) apparaissent ici, chacun avec sa propre carte.
  const offerDefs = useMemo(() => {
    const base = buildOfferDefs(familyPlans);
    const known = new Set(base.map((o) => o.id));
    const extra: OfferDef[] = shopPacks.filter((p) => !known.has(p.id)).map((p) => ({
      id: p.id, moduleId: 'monetization', rayon: 'me' as RayonId, title: p.title, price: 'Bientôt', Icon: Gift,
      action: 'shop_pack' as OfferAction, buyLabel: 'Voir le pack', text: p.tagline || p.title
    }));
    return [...base, ...extra];
  }, [familyPlans, shopPacks]);

  const stateFor = (o: OfferDef): 'open' | 'soon' | 'maintenance' | 'hidden' => {
    const raw = getModuleStatus(o.moduleId);
    // Pack de la boutique : « Bientôt » tant que le Fondateur ne l'a pas rendu visible dans Boutique > Packs.
    if (o.action === 'shop_pack') {
      const sp = shopPackOf(o);
      if (!sp || (!isSuperFounder && !packVisibleToCitizen(sp))) return 'soon';
    }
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
    // Chaque offre est liée à son module : tant que celui-ci n'est pas ouvert, l'offre reste « Bientôt ».
    const parentModule: Record<string, string> = {
      pass_trajet: 'family_trip_alerts',
      family: 'family',
      pack_famille_securite: 'family',
      pack_aines: 'family',
      chauffeur: 'pro_dashboard',
      pro: 'pro_dashboard',
      ultra: 'pro_dashboard',
    };
    const parent = parentModule[o.id];
    if (parent && !isSuperFounder && getModuleStatus(parent) !== 'ACTIVE') return 'soon';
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
          : o.id === 'pack_communaute' ? 'COMMUNAUTE'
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
    else if (o.action === 'trip_pass') {
      setShowTripPass(true);
    }
    else if (o.action === 'aines') {
      setShowAines(true);
    }
    else if (o.action === 'shop_pack') {
      const sp = shopPackOf(o);
      if (sp) setOpenShopPack(sp);
    }
  };

  return (
    <>
      <div className="space-y-3">
        {isSuperFounder && rayon === 'me' && (
          <button type="button" onClick={() => setPacksMgrOpen(true)} data-testid="packs-manage-btn" className="w-full min-h-[48px] rounded-2xl border border-dashed border-[#D4AF37]/70 text-[#D4AF37] light:text-[#A98720] font-bold text-sm flex items-center justify-center gap-2 cursor-pointer">
            <Gift className="w-4 h-4" /> Gérer les packs ({shopPacks.length})
          </button>
        )}
        {offerDefs.filter(o => o.rayon === rayon).map(o => {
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
          const previewBenefits = (o.benefits || []).slice(0, 4);
          const remainingCount = Math.max(0, (o.benefits?.length || 0) - previewBenefits.length);
          return (
            <div key={o.id} className={CARD} data-testid={`offer-card-${o.id}`}>
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="text-sm font-bold text-[#D4AF37] light:text-[#A98720] flex items-center gap-1.5">
                  <o.Icon className="w-5 h-5 shrink-0" /> {o.title}
                </span>
                <span className="text-xs px-2.5 py-0.5 rounded-full bg-[#D4AF37]/20 text-[#D4AF37] light:text-[#A98720] font-bold border border-[#D4AF37]/30 font-mono">
                  {o.id === 'pro' && launchOffers?.PRO?.active && launchOffers.PRO.remaining > 0
                    ? `${formatXof(priceWithFees(launchOffers.PRO.monthlyXof))} / mois`
                    : (shopPackOf(o) ? `${priceWithFees(shopPackOf(o)!.priceNetXof).toLocaleString('fr-FR')} FCFA` : o.price)}
                </span>
              </div>
              <p className="text-sm text-gray-300 light:text-[#171513] leading-relaxed">{o.text}</p>
              {previewBenefits.length > 0 && (
                <ul className="space-y-1.5 pt-2 border-t border-white/10 light:border-[#E5E0D5]">
                  {previewBenefits.map((b, idx) => (
                    <li key={idx} className="flex items-start gap-2 text-xs text-gray-200 light:text-[#171513]">
                      <Check className="w-3.5 h-3.5 mt-0.5 shrink-0 text-emerald-400 light:text-emerald-700" />
                      <span>{b}</span>
                    </li>
                  ))}
                  {remainingCount > 0 && (
                    <li className="text-[11px] font-bold text-[#D4AF37] light:text-[#A98720] pl-5">
                      + {remainingCount} autre(s) avantage(s) inclus dans le récapitulatif
                    </li>
                  )}
                </ul>
              )}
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
      <AinesModal isOpen={showAines} onClose={() => setShowAines(false)} />
      {isSuperFounder && <PacksManager isOpen={packsMgrOpen} packs={shopPacks} save={saveShopPacks} onClose={() => setPacksMgrOpen(false)} />}
      <PackModal pack={openShopPack} isFounder={isSuperFounder} onClose={() => setOpenShopPack(null)} />
      <TripPassModal isOpen={showTripPass} onClose={() => setShowTripPass(false)} />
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
  initialManageOpen?: boolean;
  /** Montre un seul rayon (ex. « biz » dans l'Espace Pro : offres d'entreprise uniquement). */
  onlyRayon?: RayonId;
}

/** Page plein écran « Toutes les offres », groupée par rayon. */
export const OffersPage: React.FC<OffersPageProps> = ({ isOpen, onClose, onOpenFamily, initialManageOpen = false, onlyRayon }) => {
  const [rayon, setRayon] = useState<RayonId>(onlyRayon ?? 'me');
  const [showManage, setShowManage] = useState(initialManageOpen);
  const access = useRayonAccess();
  const stateOf = access.stateOf;
  const visibleRayons = onlyRayon ? access.visibleRayons.filter(r => r.id === onlyRayon) : access.visibleRayons;

  React.useEffect(() => {
    if (isOpen && initialManageOpen) {
      setShowManage(true);
    }
  }, [isOpen, initialManageOpen]);

  if (!isOpen) return null;

  const activeRayon: RayonId = visibleRayons.some(r => r.id === rayon) ? rayon : (visibleRayons[0]?.id ?? rayon);
  const rayonState = visibleRayons.length ? stateOf(activeRayon) : 'maintenance';

  return (
    <div data-desktop-page="true" className="fixed inset-0 z-50 bg-[#0A0A0A] light:bg-[#FFFDF8] text-[#171513] dark:text-white overflow-y-auto font-sans animate-in fade-in">
      <PageHeader
        title="Offres & abonnements"
        subtitle="Tarifs officiels AfriSOS en FCFA"
        icon={Crown}
        onBack={onClose}
        className="mx-0"
      />

      <main className="max-w-lg mx-auto p-4 pb-10 space-y-4">
        {!onlyRayon && <div role="tablist" aria-label="Rayons d'offres" className="grid grid-cols-3 gap-1.5 p-1 rounded-2xl bg-white/5 light:bg-[#F2ECE0] border border-white/10 light:border-[#E5E0D5]">
          {visibleRayons.map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={activeRayon === id}
              onClick={() => setRayon(id)}
              className={`min-h-[52px] px-1 py-1 rounded-xl text-xs font-extrabold leading-tight flex flex-col items-center justify-center gap-0.5 text-center transition-all cursor-pointer ${activeRayon === id ? 'bg-[#D4AF37] text-[#050505] shadow' : 'text-gray-300 light:text-[#57524D] hover:bg-white/10'}`}
            >
              <Icon className="w-4 h-4 shrink-0" /> <span>{label}</span>
            </button>
          ))}
        </div>}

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
