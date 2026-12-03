import React, { useState } from 'react';
import { Crown, Car, Shield, Store, Check, Sparkles, ShieldCheck, User, Users, Building2, Route, HeartPulse, GraduationCap, Gift, Home } from 'lucide-react';
import { SubscriptionPlansModal } from './SubscriptionPlansModal';
import { SecurityPackModal } from './SecurityPackModal';
import { PopupHeader } from './Navigation/PopupHeader';
import { ModuleStatusGuard } from './ModuleStatusGuard';
import { useModuleRegistry } from '../context/ModuleRegistryContext';

interface MonetizationDrawerProps {
  isOpen: boolean;
  onClose: () => void;
}

type RayonId = 'me' | 'family' | 'biz';

const RAYONS: { id: RayonId; label: string; Icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'me', label: 'Pour moi', Icon: User },
  { id: 'family', label: 'Ma famille', Icon: Users },
  { id: 'biz', label: 'Mon entreprise', Icon: Building2 },
];

interface UpcomingOffer { id: string; title: string; text: string; Icon: React.ComponentType<{ className?: string }> }

// Offres annoncées « bientôt » : affichées pour recueillir l'intérêt, sans achat possible pour l'instant.
const UPCOMING: Record<RayonId, UpcomingOffer[]> = {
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

const UpcomingCard: React.FC<{ offer: UpcomingOffer }> = ({ offer }) => (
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

export const MonetizationDrawer: React.FC<MonetizationDrawerProps> = ({ isOpen, onClose }) => {
  const [showSubModal, setShowSubModal] = useState(false);
  const [showSecurityPackModal, setShowSecurityPackModal] = useState(false);
  const [rayon, setRayon] = useState<RayonId>('me');

  const { getModuleStatus, isModuleCitizenVisible, isSuperFounder } = useModuleRegistry();
  const securityPackStatus = getModuleStatus('security_pack') || 'COMING_SOON';
  const isSecurityPackCitizenVisible = isModuleCitizenVisible('security_pack');
  const shouldShowSecurityPackCard =
    securityPackStatus !== 'INACTIVE' &&
    ((securityPackStatus !== 'HIDDEN' && isSecurityPackCitizenVisible) || isSuperFounder);

  if (!isOpen) return null;

  return (
    <>
      <div data-desktop-overlay="true" className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 light:bg-black/45 backdrop-blur-sm p-0 sm:p-4 animate-in fade-in">
        <div 
          className="w-full max-w-lg bg-[#0A0A0A] light:bg-[#FFFDF8] text-[#171513] dark:text-white border border-[#D4AF37]/30 light:border-[#D4AF37]/40 rounded-t-3xl shadow-2xl relative max-h-[88vh] overflow-y-auto font-sans animate-bottom-sheet"
          onClick={(e) => e.stopPropagation()}
        >
          <ModuleStatusGuard moduleId="monetization" onBack={onClose} onGoHome={onClose}>
            <PopupHeader icon={Crown} title="Offres & Espace Pro" subtitle="Offres officielles AfriSOS • Tarifs en FCFA" onClose={onClose} />
            <div className="p-5 pb-8">
          <p className="text-xs text-gray-400 light:text-[#57524D] mb-4">
            Découvrez la suite de services professionnels et premium AfriSOS. Tarifs officiels en XOF (FCFA).
          </p>

          {/* Rayons : Pour moi / Ma famille / Mon entreprise */}
          <div role="tablist" aria-label="Rayons d'offres" className="grid grid-cols-3 gap-1.5 mb-4 p-1 rounded-2xl bg-white/5 light:bg-[#F2ECE0] border border-white/10 light:border-[#E5E0D5]">
            {RAYONS.map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={rayon === id}
                onClick={() => setRayon(id)}
                className={`min-h-[44px] px-1.5 rounded-xl text-[11px] font-extrabold flex items-center justify-center gap-1 transition-all cursor-pointer ${rayon === id ? 'bg-[#D4AF37] text-[#050505] shadow' : 'text-gray-300 light:text-[#57524D] hover:bg-white/10'}`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" /> <span className="truncate">{label}</span>
              </button>
            ))}
          </div>

          <div className="space-y-3 mb-4">
            {rayon === 'me' && (
              <>
            {/* 4. Pack Sécurité (visible selon le registre de modules) */}
            {shouldShowSecurityPackCard && (
              <div className="p-3.5 rounded-2xl bg-gradient-to-r from-[#1F190B] to-[#0E0E0E] light:from-[#FFFDF8] light:to-[#F7F4EC] border border-[#D4AF37]/50 light:border-[#D4AF37]/40 space-y-2.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-xs font-bold text-[#D4AF37] light:text-[#A98720] flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-[#D4AF37] light:text-[#A98720]" /> Pack Sécurité
                  </span>
                  <div className="flex items-center gap-1">
                    {securityPackStatus === 'COMING_SOON' && (
                      <span className="text-[9px] px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-400 light:text-amber-800 font-mono font-bold border border-amber-500/30">
                        🚀 Bientôt disponible
                      </span>
                    )}
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#D4AF37]/20 text-[#D4AF37] light:text-[#A98720] font-bold border border-[#D4AF37]/30 font-mono">
                      Dès 1 000 FCFA
                    </span>
                  </div>
                </div>
                <p className="text-xs text-gray-300 light:text-[#171513]">
                  Augmentez votre limite quotidienne de SOS avec SMS automatiques et le nombre de contacts de confiance notifiés.
                </p>
                <button
                  type="button"
                  onClick={() => setShowSecurityPackModal(true)}
                  className="w-full min-h-[44px] py-2.5 px-3.5 rounded-xl bg-white/10 light:bg-[#FFFDF8] hover:bg-white/15 light:hover:bg-[#F2ECE0] text-[#D4AF37] light:text-[#A98720] border border-[#D4AF37]/40 font-extrabold text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>Voir les packs</span>
                </button>
              </div>
            )}


                {UPCOMING.me.map(o => <UpcomingCard key={o.id} offer={o} />)}
              </>
            )}

            {rayon === 'family' && (
              <>
            {/* Family : plans existants */}
            <div className="p-3.5 rounded-2xl bg-gradient-to-r from-[#1F190B] to-[#0E0E0E] light:from-[#FFFDF8] light:to-[#F7F4EC] border border-[#D4AF37]/50 light:border-[#D4AF37]/40 space-y-2">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="text-xs font-bold text-[#D4AF37] light:text-[#A98720] flex items-center gap-1.5">
                  <Users className="w-4 h-4 text-[#D4AF37] light:text-[#A98720]" /> Family (Plus, Pro, Max)
                </span>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#D4AF37]/20 text-[#D4AF37] light:text-[#A98720] font-bold border border-[#D4AF37]/30 font-mono">
                  Dès 1 500 FCFA / mois
                </span>
              </div>
              <p className="text-xs text-gray-300 light:text-[#171513]">
                Protège toute ta famille : de 5 à 15 membres selon le plan, avec une réduction pour un paiement à l'année.
              </p>
            </div>

                {UPCOMING.family.map(o => <UpcomingCard key={o.id} offer={o} />)}
              </>
            )}

            {rayon === 'biz' && (
              <>
            {/* 1. AfriSOS Chauffeur Premium */}
            <div className="p-3.5 rounded-2xl bg-gradient-to-r from-[#1F190B] to-[#0E0E0E] light:from-[#FFFDF8] light:to-[#F7F4EC] border border-[#D4AF37]/50 light:border-[#D4AF37]/40 relative">
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-xs font-bold text-[#D4AF37] light:text-[#A98720] flex items-center gap-1.5">
                  <Car className="w-4 h-4 text-[#D4AF37] light:text-[#A98720]" /> Chauffeur Premium
                </span>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#D4AF37]/20 light:bg-[#D4AF37]/20 text-[#D4AF37] light:text-[#A98720] font-bold border border-[#D4AF37]/30 font-mono">
                  3 000 FCFA / mois
                </span>
              </div>
              <p className="text-xs text-gray-300 light:text-[#171513] mb-2">
                Alertes avancées en temps réel, zones à risque et contournements, SOS spécifique conducteurs.
              </p>
              <div className="flex items-center gap-3 text-[10px] text-gray-400 light:text-[#57524D]">
                <span className="flex items-center gap-1"><Check className="w-3 h-3 text-emerald-400 light:text-emerald-700" /> Zones à risque</span>
                <span className="flex items-center gap-1"><Check className="w-3 h-3 text-emerald-400 light:text-emerald-700" /> Historique VIP</span>
              </div>
            </div>

            {/* 2. AfriSOS Pro */}
            <div className="p-3.5 rounded-2xl bg-[#141414] light:bg-[#F7F4EC] border border-white/10 light:border-[#E5E0D5]">
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-xs font-bold text-[#E6C75A] light:text-[#A98720] flex items-center gap-1.5">
                  <Shield className="w-4 h-4 text-[#D4AF37] light:text-[#A98720]" /> Compte Pro & Indépendant
                </span>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-purple-500/20 light:bg-purple-100 text-purple-300 light:text-purple-900 font-bold border border-purple-500/30 light:border-purple-200 font-mono">
                  10 000 FCFA / mois
                </span>
              </div>
              <p className="text-xs text-gray-300 light:text-[#171513]">
                Outils professionnels & analytiques avancés, rapports de sécurité géolocalisés détaillés.
              </p>
            </div>

            {/* 3. Ultra & Flottes */}
            <div className="p-3.5 rounded-2xl bg-[#141414] light:bg-[#F7F4EC] border border-white/10 light:border-[#E5E0D5]">
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-xs font-bold text-amber-300 light:text-amber-800 flex items-center gap-1.5">
                  <Store className="w-4 h-4 text-[#D4AF37] light:text-[#A98720]" /> Offre Ultra (Flottes)
                </span>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/20 light:bg-amber-100 text-amber-300 light:text-amber-900 font-bold border border-amber-500/30 light:border-amber-200 font-mono">
                  Sur mesure
                </span>
              </div>
              <p className="text-xs text-gray-300 light:text-[#171513]">
                Gestion multi-utilisateurs et flottes de véhicules pour compagnies de transport et sécurité.
              </p>
            </div>


                {UPCOMING.biz.map(o => <UpcomingCard key={o.id} offer={o} />)}
              </>
            )}
          </div>

          <div className="space-y-2">
            <button
              onClick={() => setShowSubModal(true)}
              className="w-full min-h-[48px] py-3 rounded-xl bg-gradient-to-r from-[#E6C65A] via-[#D4AF37] to-[#C59F2D] text-[#050505] font-black text-xs flex items-center justify-center gap-2 shadow-md hover:brightness-105 active:scale-[0.98] transition-all cursor-pointer"
            >
              <Sparkles className="w-4 h-4" />
              <span>Voir tous les abonnements & tarifs</span>
            </button>
            <button
              onClick={onClose}
              className="w-full min-h-[44px] py-2.5 rounded-xl bg-white/5 light:bg-[#F7F4EC] text-gray-300 light:text-[#171513] font-bold text-xs border border-white/10 light:border-[#E5E0D5] hover:bg-white/10 transition-colors cursor-pointer"
            >
              Fermer
            </button>
          </div>
            </div>
          </ModuleStatusGuard>

        </div>
      </div>

      <SubscriptionPlansModal 
        isOpen={showSubModal}
        onClose={() => { setShowSubModal(false); onClose(); }}
      />

      <SecurityPackModal
        isOpen={showSecurityPackModal}
        onClose={() => setShowSecurityPackModal(false)}
      />
    </>
  );
};
