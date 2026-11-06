import React, { useState, useEffect, useCallback } from 'react';
import { Badge, BadgeTier } from '../../types';
import { BadgeService } from '../../services/BadgeService';
import { ALL_BADGES } from '../../shared/badges';
import { Sparkles, Award, CheckCircle2 } from 'lucide-react';

const TIER_CONFIG: Record<BadgeTier, { label: string; textClass: string; bgClass: string; borderClass: string }> = {
  bronze: {
    label: 'Bronze',
    textClass: 'text-amber-700 dark:text-amber-400',
    bgClass: 'bg-amber-700/10 dark:bg-amber-700/20',
    borderClass: 'border-amber-700/30 dark:border-amber-700/40'
  },
  silver: {
    label: 'Argent',
    textClass: 'text-slate-600 dark:text-slate-300',
    bgClass: 'bg-slate-400/15 dark:bg-slate-500/20',
    borderClass: 'border-slate-400/30 dark:border-slate-400/40'
  },
  gold: {
    label: 'Or',
    textClass: 'text-[#D4AF37]',
    bgClass: 'bg-[#D4AF37]/15 dark:bg-[#D4AF37]/20',
    borderClass: 'border-[#D4AF37]/40 dark:border-[#D4AF37]/50'
  }
};

/**
 * Résout les métadonnées officielles depuis le catalogue partagé ALL_BADGES via badge.id,
 * garantissant que les badges enregistrés dans users/{uid}.badges avec d'anciens libellés
 * ou des objets bruts s'affichent toujours avec le nom, l'icône, la description et la catégorie actuels.
 */
const resolveBadgeDisplay = (badge: Badge): Badge => {
  const def = ALL_BADGES.find(b => b.id === badge.id);
  if (!def) return badge;

  const hasLegacySentinelCongrats = badge.congratsMessage && /sentinel/i.test(badge.congratsMessage);
  const congratsMessage = (!hasLegacySentinelCongrats && badge.congratsMessage)
    ? badge.congratsMessage
    : (def.defaultCongrats || badge.congratsMessage);

  return {
    ...badge,
    name: def.name,
    icon: def.icon,
    description: def.description,
    category: def.category,
    tier: def.tier || badge.tier,
    congratsMessage
  };
};

export const BadgeCelebrationModal: React.FC = () => {
  const [activeBadges, setActiveBadges] = useState<Badge[] | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    const handleCelebrateEvent = (event: Event) => {
      const customEvt = event as CustomEvent<{ badges: Badge[] }>;
      const incoming = customEvt.detail?.badges;
      if (Array.isArray(incoming) && incoming.length > 0) {
        setActiveBadges(prev => {
          if (!prev || prev.length === 0) {
            return incoming;
          }
          const existingIds = new Set(prev.map(b => b.id));
          const newOnes = incoming.filter(b => !existingIds.has(b.id));
          return [...prev, ...newOnes];
        });
      }
    };

    window.addEventListener('afrisos_celebrate_badges', handleCelebrateEvent);
    return () => {
      window.removeEventListener('afrisos_celebrate_badges', handleCelebrateEvent);
    };
  }, []);

  const handleDismiss = useCallback(async () => {
    if (!activeBadges || activeBadges.length === 0 || isSubmitting) return;

    setIsSubmitting(true);
    const badgeIds = activeBadges.map(b => b.id);

    try {
      if (badgeIds.length === 1) {
        await BadgeService.markBadgeCelebrated(badgeIds[0]);
      } else {
        await BadgeService.markBadgesCelebrated(badgeIds);
      }
    } catch (e) {
      console.warn('[BadgeCelebration] Erreur marquage celebration:', e);
    } finally {
      setActiveBadges(null);
      setIsSubmitting(false);
    }
  }, [activeBadges, isSubmitting]);

  if (!activeBadges || activeBadges.length === 0) return null;

  const resolvedBadges = activeBadges.map(resolveBadgeDisplay);
  const isMultiBadge = resolvedBadges.length > 1;
  const singleBadge = resolvedBadges[0];

  return (
    <div 
      className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-200"
      role="dialog"
      aria-modal="true"
      aria-labelledby="badge-celebration-title"
    >
      {/* ========================================================
          CAS 1 : RATTRAPAGE GROUPÉ (Plusieurs badges d'un coup)
          ======================================================== */}
      {isMultiBadge ? (
        <div 
          className="w-full max-w-lg max-h-[90vh] flex flex-col bg-white dark:bg-[#121212] border-2 border-[#D4AF37] rounded-3xl p-5 sm:p-6 shadow-2xl relative overflow-hidden animate-in zoom-in-95 duration-200"
        >
          {/* Glow ambient */}
          <div className="absolute -top-24 -left-24 w-52 h-52 bg-[#D4AF37]/20 rounded-full blur-3xl pointer-events-none" />
          <div className="absolute -bottom-24 -right-24 w-52 h-52 bg-[#D4AF37]/20 rounded-full blur-3xl pointer-events-none" />

          {/* En-tête synthèse */}
          <div className="text-center mb-4">
            <div className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-[#D4AF37]/15 border border-[#D4AF37]/30 text-[#D4AF37] text-xs font-black uppercase tracking-wider mb-2">
              <Sparkles className="w-3.5 h-3.5 fill-[#D4AF37]" />
              <span>Rattrapage Récompenses Citoyennes</span>
            </div>
            <h2 id="badge-celebration-title" className="text-xl sm:text-2xl font-black text-gray-900 dark:text-white font-serif">
              🎉 Tu as débloqué {resolvedBadges.length} badges !
            </h2>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 max-w-sm mx-auto">
              Félicitations pour votre engagement continu au service de la communauté.
            </p>
          </div>

          {/* Grille défilable de badges */}
          <div className="flex-1 overflow-y-auto no-scrollbar space-y-2.5 my-2 pr-1 max-h-[50vh]">
            {resolvedBadges.map((badge) => {
              const tierInfo = badge.tier ? TIER_CONFIG[badge.tier] : TIER_CONFIG.bronze;
              return (
                <div 
                  key={badge.id}
                  className="flex items-center gap-3 p-3 rounded-2xl bg-gray-50 dark:bg-[#181818] border border-gray-200 dark:border-gray-800/80 shadow-xs hover:border-[#D4AF37]/40 transition-colors"
                >
                  <div className="w-12 h-12 rounded-xl bg-white dark:bg-black/40 border border-gray-200 dark:border-gray-700/60 flex items-center justify-center text-2xl shrink-0 shadow-xs">
                    {badge.icon}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1">
                      <h4 className="text-xs font-black text-gray-900 dark:text-white truncate">
                        {badge.name}
                      </h4>
                      <span className={`text-[9px] font-bold px-2 py-0.5 rounded-full border shrink-0 ${tierInfo.bgClass} ${tierInfo.textClass} ${tierInfo.borderClass}`}>
                        {tierInfo.label}
                      </span>
                    </div>
                    <p className="text-[11px] text-gray-500 dark:text-gray-400 line-clamp-1 mt-0.5">
                      {badge.description}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Message de félicitations global */}
          <div className="p-3 rounded-2xl bg-amber-500/10 dark:bg-amber-400/5 border border-[#D4AF37]/30 text-xs text-amber-950 dark:text-amber-200 font-medium leading-relaxed my-3 text-center">
            « Tous ces insignes ont été ajoutés à votre profil officiel AfriSOS. Merci pour votre vigilance citoyenne ! »
          </div>

          {/* Bouton unique de validation */}
          <button
            onClick={handleDismiss}
            disabled={isSubmitting}
            className="w-full py-3.5 px-6 rounded-2xl bg-gradient-to-r from-[#D4AF37] via-amber-400 to-[#D4AF37] hover:brightness-105 text-black font-black text-sm uppercase tracking-wider shadow-md hover:shadow-lg active:scale-95 transition-all min-h-[48px] flex items-center justify-center gap-2"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>Super ! Tout valider ({activeBadges.length})</span>
          </button>
        </div>
      ) : (
        /* ========================================================
           CAS 2 : UN SEUL BADGE DÉBLOQUÉ (Célébration individuelle)
           ======================================================== */
        <div 
          className="w-full max-w-sm bg-white dark:bg-[#121212] border-2 border-[#D4AF37] rounded-3xl p-6 text-center shadow-2xl relative overflow-hidden animate-in zoom-in-95 duration-200"
        >
          {/* Glow ambient doré */}
          <div className="absolute -top-24 -left-24 w-48 h-48 bg-[#D4AF37]/20 rounded-full blur-3xl pointer-events-none" />
          <div className="absolute -bottom-24 -right-24 w-48 h-48 bg-[#D4AF37]/20 rounded-full blur-3xl pointer-events-none" />

          {/* En-tête félicitations */}
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#D4AF37]/15 border border-[#D4AF37]/30 text-[#D4AF37] text-[11px] font-black uppercase tracking-wider mb-4">
            <Sparkles className="w-3.5 h-3.5 fill-[#D4AF37]" />
            <span>Nouveau Badge Débloqué !</span>
          </div>

          {/* Icône du badge avec aura lumineuse */}
          <div className="relative mx-auto my-2 w-24 h-24 flex items-center justify-center">
            <div className="absolute inset-0 bg-gradient-to-tr from-[#D4AF37]/30 via-amber-400/20 to-transparent rounded-full animate-pulse" />
            <div className="relative w-20 h-20 rounded-2xl bg-gradient-to-b from-amber-50 to-white dark:from-[#1E1E1E] dark:to-[#0A0A0A] border-2 border-[#D4AF37] flex items-center justify-center shadow-lg">
              <span className="text-4xl select-none transform transition-transform hover:scale-110 duration-200">
                {singleBadge.icon}
              </span>
            </div>
          </div>

          {/* Nom du badge et palier */}
          <div className="mt-3 mb-1">
            <h3 id="badge-celebration-title" className="text-lg font-black text-gray-900 dark:text-white font-serif">
              {singleBadge.name}
            </h3>
            {singleBadge.tier && (
              <span className={`inline-block mt-1 text-[9px] font-bold px-2.5 py-0.5 rounded-full border ${TIER_CONFIG[singleBadge.tier].bgClass} ${TIER_CONFIG[singleBadge.tier].textClass} ${TIER_CONFIG[singleBadge.tier].borderClass}`}>
                Palier {TIER_CONFIG[singleBadge.tier].label}
              </span>
            )}
          </div>

          {/* Description */}
          <p className="text-xs text-gray-500 dark:text-gray-400 mb-3 px-2 line-clamp-2">
            {singleBadge.description}
          </p>

          {/* Message de félicitations */}
          <div className="p-3.5 rounded-2xl bg-amber-500/10 dark:bg-amber-400/5 border border-[#D4AF37]/30 text-xs text-amber-950 dark:text-amber-200 font-medium leading-relaxed mb-6">
            « {singleBadge.congratsMessage || "Félicitations pour votre engagement citoyen au service de la sécurité de tous !"} »
          </div>

          {/* Bouton Super ! */}
          <button
            onClick={handleDismiss}
            disabled={isSubmitting}
            className="w-full py-3.5 px-6 rounded-2xl bg-gradient-to-r from-[#D4AF37] via-amber-400 to-[#D4AF37] hover:brightness-105 text-black font-black text-sm uppercase tracking-wider shadow-md hover:shadow-lg active:scale-95 transition-all min-h-[48px] flex items-center justify-center gap-2"
          >
            <Award className="w-4 h-4" />
            <span>Super !</span>
          </button>
        </div>
      )}
    </div>
  );
};
