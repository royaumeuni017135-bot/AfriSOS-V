import React, { useState } from 'react';
import { ArrowLeft, Car, Shield, Store, ShieldCheck, Users, User, Building2, Route, HeartPulse, GraduationCap, Gift, Home, Crown } from 'lucide-react';
import { SubscriptionPlansModal } from './SubscriptionPlansModal';
import { SecurityPackModal } from './SecurityPackModal';
import { useModuleRegistry } from '../context/ModuleRegistryContext';

export type RayonId = 'me' | 'family' | 'biz';

export const RAYONS: { id: RayonId; label: string; Icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'me', label: 'Pour moi', Icon: User },
  { id: 'family', label: 'Ma famille', Icon: Users },
  { id: 'biz', label: 'Mon entreprise', Icon: Building2 },
];

export interface UpcomingOffer { id: string; title: string; text: string; Icon: React.ComponentType<{ className?: string }> }

// Offres annoncées « bientôt » : affichées pour recueillir l'intérêt, sans achat possible pour l'instant.
export const UPCOMING: Record<RayonId, UpcomingOffer[]> = {
  me: [
    { id: 'pass_trajet', title: 'Pass Trajet / Taxi', text: '1 à 7 jours : lien de suivi prolongé et alerte si tu n\'arrives pas à l\'heure.', Icon: Route },
    { id: 'pack_etudiant', title: 'Pack Étudiant', text: 'Prix réduit, par trimestre, pour les étudiants.', Icon: GraduationCap },
    { id: 'offrir_pack', title: 'Offrir un pack', text: 'Offre un Pack Sécurité à un proche, il le reçoit directement.', Icon: Gift },
  ],
  family: [
    { id: 'pack_famille_securite', title: 'Pack Famille Sécurité', text: 'Un seul paiement couvre toi et 3 à 5 proches.', Icon: Home },
    { id: 'pack_aines', title: 'Pack Aînés / Parents', text: 'Alerte si un parent ne donne plus signe de vie.', Icon: HeartPulse },
  ],
  biz: [
    { id: 'pack_communaute', title: 'Pack Quartier / École / Association', text: 'Une alerte pour tout un groupe : habitants, élèves ou membres.', Icon: Users },
  ],
};

export const UpcomingCard: React.FC<{ offer: UpcomingOffer }> = ({ offer }) => (
  <div className="p-3.5 rounded-2xl bg-[#141414] light:bg-[#F7F4EC] border border-dashed border-[#D4AF37]/40 light:border-[#D4AF37]/50">
    <div className="flex items-center justify-between gap-2 mb-1.5">
      <span className="text-xs font-bold text-[#E6C75A] light:text-[#A98720] flex items-center gap-1.5">
        <offer.Icon className="w-4 h-4 text-[#D4AF37] light:text-[#A98720]" /> {offer.title}
      </span>
      <span className="text-[9px] px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-400 light:text-amber-800 font-mono font-bold border border-amber-500/30 shrink-0">
        🚀 Bientôt
      </span>
    </div>
    <p className="text-xs text-gray-300 light:text-[#171513]">{offer.text}</p>
  </div>
);


interface OffersPageProps {
  isOpen: boolean;
  onClose: () => void;
}

interface Offer {
  id: string;
  title: string;
  text: string;
  price: string;
  Icon: React.ComponentType<{ className?: string }>;
  cta?: { label: string; action: 'packs' | 'plans' };
}

const OFFERS: Record<RayonId, Offer[]> = {
  me: [
    { id: 'security_pack', title: 'Pack Sécurité', price: 'Dès 1 100 FCFA', Icon: ShieldCheck, text: 'Plus de SOS par jour, SMS automatiques et plus de contacts de confiance prévenus. Tu peux aussi créer ton pack SMS sur mesure.', cta: { label: 'Voir les packs', action: 'packs' } },
    { id: 'sentinel_pass', title: 'Pass Sentinelle & Privilèges', price: '3 000 FCFA / 30 jours', Icon: Shield, text: 'Les avantages Sentinelle pendant 30 jours.', cta: { label: 'Voir le pass', action: 'plans' } },
  ],
  family: [
    { id: 'family', title: 'Family (Plus, Pro, Max)', price: 'Dès 1 500 FCFA / mois', Icon: Users, text: 'Protège toute ta famille : de 5 à 15 membres selon le plan, avec une réduction pour un paiement à l\'année.' },
  ],
  biz: [
    { id: 'chauffeur', title: 'Chauffeur Premium', price: '3 000 FCFA / mois', Icon: Car, text: 'Alertes avancées en temps réel, zones à risque et contournements, SOS spécifique conducteurs.', cta: { label: 'Voir les abonnements', action: 'plans' } },
    { id: 'pro', title: 'Compte Pro & Indépendant', price: '10 000 FCFA / mois', Icon: Shield, text: 'Outils professionnels et analytiques avancés, rapports de sécurité géolocalisés détaillés.', cta: { label: 'Voir les abonnements', action: 'plans' } },
    { id: 'ultra', title: 'Offre Ultra (Flottes)', price: 'Sur mesure', Icon: Store, text: 'Gestion multi-utilisateurs et flottes de véhicules pour compagnies de transport et sécurité.', cta: { label: 'Voir les abonnements', action: 'plans' } },
  ],
};

export const RAYON_MODULE_IDS: Record<RayonId, string> = {
  me: 'offers_rayon_me',
  family: 'offers_rayon_family',
  biz: 'offers_rayon_biz'
};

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
  <div className="p-4 rounded-2xl bg-white/5 light:bg-[#F7F4EC] border border-[#D4AF37]/30 text-center text-xs text-gray-300 light:text-[#171513]">
    {state === 'soon' ? '🚀 Ce rayon arrive bientôt.' : '🛠️ Ce rayon est en maintenance. Reviens dans un instant.'}
  </div>
);

export const OffersPage: React.FC<OffersPageProps> = ({ isOpen, onClose }) => {
  const [rayon, setRayon] = useState<RayonId>('me');
  const [showPlans, setShowPlans] = useState(false);
  const [showPacks, setShowPacks] = useState(false);
  const { getModuleStatus, isModuleCitizenVisible, isSuperFounder } = useModuleRegistry();
  const { visibleRayons, stateOf } = useRayonAccess();
  const packStatus = getModuleStatus('security_pack') || 'COMING_SOON';
  const packVisible = packStatus !== 'INACTIVE' && ((packStatus !== 'HIDDEN' && isModuleCitizenVisible('security_pack')) || isSuperFounder);

  if (!isOpen) return null;

  const activeRayon: RayonId = visibleRayons.some(r => r.id === rayon) ? rayon : (visibleRayons[0]?.id ?? rayon);
  const rayonState = visibleRayons.length ? stateOf(activeRayon) : 'maintenance';
  const offers = OFFERS[activeRayon].filter(o => o.id !== 'security_pack' || packVisible);

  return (
    <>
      <div data-desktop-overlay="true" className="fixed inset-0 z-50 bg-[#0A0A0A] light:bg-[#FFFDF8] text-[#171513] dark:text-white overflow-y-auto font-sans animate-in fade-in">
        <header className="sticky top-0 z-10 flex items-center gap-3 px-4 py-3 bg-[#0A0A0A]/95 light:bg-[#FFFDF8]/95 backdrop-blur border-b border-[#D4AF37]/30">
          <button
            type="button"
            onClick={onClose}
            aria-label="Retour"
            className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center bg-white/5 light:bg-[#F2ECE0] border border-white/10 light:border-[#E5E0D5] text-[#D4AF37] light:text-[#A98720] cursor-pointer active:scale-95 transition-all"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="min-w-0">
            <h1 className="text-sm font-black text-[#D4AF37] light:text-[#A98720] flex items-center gap-1.5"><Crown className="w-4 h-4" /> Toutes les offres</h1>
            <p className="text-[11px] text-gray-400 light:text-[#57524D] truncate">Tarifs officiels AfriSOS en FCFA</p>
          </div>
        </header>

        <main className="max-w-lg mx-auto p-4 pb-10 space-y-4">
          <div role="tablist" aria-label="Rayons d'offres" className="grid grid-cols-3 gap-1.5 p-1 rounded-2xl bg-white/5 light:bg-[#F2ECE0] border border-white/10 light:border-[#E5E0D5]">
            {visibleRayons.map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={activeRayon === id}
                onClick={() => setRayon(id)}
                className={`min-h-[44px] px-1.5 rounded-xl text-[11px] font-extrabold flex items-center justify-center gap-1 transition-all cursor-pointer ${activeRayon === id ? 'bg-[#D4AF37] text-[#050505] shadow' : 'text-gray-300 light:text-[#57524D] hover:bg-white/10'}`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" /> <span className="truncate">{label}</span>
              </button>
            ))}
          </div>

          {rayonState !== 'open' ? <RayonNotice state={rayonState} /> : (
          <div className="space-y-3">
            {offers.map(o => (
              <div key={o.id} className="p-4 rounded-2xl bg-gradient-to-r from-[#1F190B] to-[#0E0E0E] light:from-[#FFFDF8] light:to-[#F7F4EC] border border-[#D4AF37]/50 light:border-[#D4AF37]/40 space-y-2.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-xs font-bold text-[#D4AF37] light:text-[#A98720] flex items-center gap-1.5">
                    <o.Icon className="w-4 h-4" /> {o.title}
                  </span>
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#D4AF37]/20 text-[#D4AF37] light:text-[#A98720] font-bold border border-[#D4AF37]/30 font-mono">{o.price}</span>
                </div>
                <p className="text-xs text-gray-300 light:text-[#171513]">{o.text}</p>
                {o.cta && (
                  <button
                    type="button"
                    onClick={() => (o.cta!.action === 'packs' ? setShowPacks(true) : setShowPlans(true))}
                    className="w-full min-h-[44px] py-2.5 px-3.5 rounded-xl bg-gradient-to-r from-[#E6C65A] via-[#D4AF37] to-[#C59F2D] text-[#050505] font-black text-xs cursor-pointer active:scale-[0.98] transition-all"
                  >
                    {o.cta.label}
                  </button>
                )}
              </div>
            ))}
            {UPCOMING[activeRayon].map(o => <UpcomingCard key={o.id} offer={o} />)}
          </div>
          )}
        </main>
      </div>

      <SubscriptionPlansModal isOpen={showPlans} onClose={() => setShowPlans(false)} />
      <SecurityPackModal isOpen={showPacks} onClose={() => setShowPacks(false)} />
    </>
  );
};
