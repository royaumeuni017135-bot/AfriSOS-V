import React, { useState } from 'react';
import { RaphaelChatAvatar } from './Copilot/ChatAvatars';
import { 
  Wrench, 
  Sparkles, 
  Lock, 
  ArrowLeft, 
  Home, 
  Clock, 
  AlertTriangle,
  Crown,
  CheckCircle2,
  Sliders,
  Settings
} from 'lucide-react';
import { useModuleRegistry } from '../context/ModuleRegistryContext';
import { ModuleStatus } from '../types/moduleRegistry';

interface ModuleStatusGuardProps {
  moduleId: string;
  onBack?: () => void;
  onGoHome?: () => void;
  /** Cache la petite roue du garde quand la page a déjà sa propre roue Fondateur (évite deux roues superposées). */
  hideGear?: boolean;
  children: React.ReactNode;
}

export const ModuleStatusGuard: React.FC<ModuleStatusGuardProps> = ({
  moduleId,
  onBack,
  onGoHome,
  hideGear,
  children
}) => {
  const { getModule, canAccessModule, isSuperFounder, setModuleStatus } = useModuleRegistry();
  const mod = getModule(moduleId);
  const { allowed, status, reason } = canAccessModule(moduleId);
  const [isUpdating, setIsUpdating] = useState(false);
  const [gearOpen, setGearOpen] = useState(false);

  const isStrictBlockedSentinel = (moduleId === 'sentinel' || mod?.parentId === 'sentinel') && status !== 'ACTIVE' && !isSuperFounder;

  // If the module is ACTIVE or if the user is Supreme Founder (and not a strictly blocked sentinel module), render directly
  if (allowed && status === 'ACTIVE') {
    return <>{children}</>;
  }

  // SUPER FOUNDER INSPECTION MODE (SUPREME_FOUNDER):
  // Gives total visibility of the module interface with a persistent state banner & instant control
  // (Previously blocked sentinel when not ACTIVE, now open for founder inspection)
  if (isSuperFounder && !isStrictBlockedSentinel) {
    let statusLabel = 'DÉSACTIVÉ';
    let statusBg = 'bg-red-950/80 border-red-500/40 text-red-200';
    let badgeColor = 'bg-red-500/30 text-red-100 border-red-500/50';

    if (status === 'MAINTENANCE') {
      statusLabel = 'EN MAINTENANCE';
      statusBg = 'bg-amber-950/80 border-amber-500/40 text-amber-200';
      badgeColor = 'bg-amber-500/30 text-amber-100 border-amber-500/50';
    } else if (status === 'COMING_SOON') {
      statusLabel = 'BIENTÔT DISPONIBLE';
      statusBg = 'bg-[#2A230F] border-[#D4AF37]/40 text-[#D4AF37]';
      badgeColor = 'bg-[#D4AF37]/30 text-[#FFE58F] border-[#D4AF37]/50';
    } else if (status === 'HIDDEN') {
      statusLabel = 'MASQUÉ AUX CITOYENS';
      statusBg = 'bg-gray-900/85 border-gray-700 text-gray-200';
      badgeColor = 'bg-gray-700/60 text-gray-100 border-gray-600';
    } else if (status === 'ERROR') {
      statusLabel = 'ANOMALIE TECHNIQUE (ERREUR)';
      statusBg = 'bg-rose-950/90 border-rose-500/60 text-rose-200';
      badgeColor = 'bg-rose-600/40 text-rose-100 border-rose-500';
    }

    const handleQuickStatusChange = async (newStatus: ModuleStatus) => {
      try {
        setIsUpdating(true);
        await setModuleStatus(moduleId, newStatus);
      } finally {
        setIsUpdating(false);
      }
    };

    return (
      <div className="contents" data-testid="module-guard-inspection">
        {/* Engrenage flottant Fondateur : remplace l'ancien bandeau « Mode Inspection » */}
        <div
          className={`fixed right-3 z-40 flex-col items-end gap-2 ${hideGear ? 'hidden' : 'flex'}`}
          style={{ bottom: 'calc(env(safe-area-inset-bottom, 0px) + 84px)' }}
        >
          {gearOpen && (
            <div className={`w-64 rounded-2xl border p-3 shadow-2xl backdrop-blur-lg space-y-2 text-xs ${statusBg}`}>
              <p className="font-black text-[11px] uppercase tracking-wide text-[#D4AF37] truncate">{mod?.name || moduleId}</p>
              <span className={`inline-block text-[9px] font-mono font-black px-1.5 py-0.5 rounded border uppercase ${badgeColor}`}>
                Citoyens : {statusLabel}
              </span>
              <select
                value={status}
                disabled={isUpdating}
                onChange={(e) => handleQuickStatusChange(e.target.value as ModuleStatus)}
                aria-label="Modifier le statut du module"
                className="w-full bg-black/60 border border-white/20 text-white font-mono text-[11px] font-bold rounded-lg px-2 py-1.5 focus:outline-none focus:border-[#D4AF37] cursor-pointer"
              >
                <option value="ACTIVE" className="bg-black text-green-400">ACTIF (Citoyens)</option>
                <option value="INACTIVE" className="bg-black text-red-400">DÉSACTIVÉ</option>
                <option value="MAINTENANCE" className="bg-black text-amber-400">MAINTENANCE</option>
                <option value="COMING_SOON" className="bg-black text-[#D4AF37]">BIENTÔT DISPONIBLE</option>
                <option value="HIDDEN" className="bg-black text-gray-400">MASQUÉ</option>
                <option value="ERROR" className="bg-black text-rose-500">ERREUR TECHNIQUE</option>
              </select>
            </div>
          )}
          <button
            type="button"
            data-testid="founder-module-gear"
            onClick={() => setGearOpen((v) => !v)}
            aria-label="Réglages du module (Fondateur)"
            className="w-9 h-9 rounded-full bg-black/70 border border-[#D4AF37]/70 text-[#D4AF37] shadow-lg flex items-center justify-center cursor-pointer active:scale-95 opacity-80 hover:opacity-100"
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>

        {/* Live module rendering */}
        {/* « contents » : le garde ne change pas la mise en page, l'écran défile comme quand le module est actif */}
        <div className="contents">
          {children}
        </div>
      </div>
    );
  }

  // 1. MAINTENANCE STATE VIEW (FOR REGULAR CITIZENS)
  if (status === 'MAINTENANCE') {
    const handleBackClick = onBack || onGoHome;
    return (
      <div className="w-full min-h-[75vh] flex flex-col items-center justify-center p-6 text-center space-y-6 animate-in fade-in zoom-in-95 duration-300">
        <div className="relative">
          <div className="absolute -inset-4 rounded-full bg-amber-500/20 blur-2xl animate-pulse" />
          <div className="relative w-20 h-20 rounded-3xl bg-gradient-to-b from-amber-500/20 to-amber-950/40 border border-amber-500/40 flex items-center justify-center text-amber-400 shadow-2xl backdrop-blur-xl">
            <Wrench className="w-10 h-10 animate-bounce" />
          </div>
        </div>

        <div className="space-y-3 max-w-md">
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-amber-500/10 text-amber-400 font-mono text-[10px] font-black uppercase tracking-[0.2em] border border-amber-500/30 shadow-sm">
            <Clock className="w-3.5 h-3.5" />
            <span>Mise à niveau souveraine</span>
          </div>

          <h2 className="text-2xl font-black font-serif text-transparent bg-clip-text bg-gradient-to-r from-amber-200 via-amber-400 to-amber-500 tracking-tight">
            {mod?.name || 'Service'} temporairement suspendu
          </h2>

          <p className="text-xs text-gray-300 dark:text-gray-300 leading-relaxed font-sans px-2">
            {mod?.maintenanceMessage || reason || 'Nos équipes techniques effectuent une mise à niveau pour garantir des performances et une sécurité optimales.'}
          </p>
        </div>

        <div className="pt-3">
          {handleBackClick && (
            <button
              type="button"
              onClick={handleBackClick}
              className="relative before:absolute before:-inset-[7px] before:content-[''] inline-flex items-center gap-[4px] h-[30px] px-[10px] py-[4px] rounded-[10px] bg-white/5 hover:bg-white/10 dark:bg-black/60 dark:hover:bg-black/80 border border-amber-500/40 text-amber-300 hover:text-amber-200 text-[11px] leading-[14px] font-bold transition-all duration-300 shadow-sm active:scale-95 cursor-pointer"
            >
              <ArrowLeft className="w-[14px] h-[14px] text-amber-400 shrink-0" />
              <span>Retour</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  // 2. COMING SOON STATE VIEW (FOR REGULAR CITIZENS - PRESTIGIOUS LUXURY GOLD THEMING)
  if (status === 'COMING_SOON' || isStrictBlockedSentinel) {
    const handleBackClick = onBack || onGoHome;
    return (
      <div data-testid={`module-coming-soon-${moduleId}`} className="w-full min-h-[78vh] flex flex-col items-center justify-center p-6 text-center space-y-7 animate-in fade-in zoom-in-95 duration-300">
        {/* Glowing Crown / Sparkles Prestige Emblem */}
        <div className="relative">
          <div className="absolute -inset-6 rounded-full bg-gradient-to-r from-[#D4AF37]/30 via-amber-500/20 to-[#AA7C11]/30 blur-3xl animate-pulse" />
          <div className="relative w-24 h-24 rounded-3xl bg-gradient-to-b from-[#FFFDF8] via-[#FAF3E0] to-[#EFE2C3] dark:from-[#D4AF37]/25 dark:via-amber-950/40 dark:to-black/80 border-2 border-[#D4AF37] dark:border-[#D4AF37]/60 flex items-center justify-center text-[#7A5B00] dark:text-[#D4AF37] shadow-xl backdrop-blur-2xl">
            {moduleId === 'copilot' ? <RaphaelChatAvatar size={76} /> : <Sparkles className="w-12 h-12 text-[#A98720] dark:text-[#FFE58F] animate-pulse drop-shadow-sm" />}
            <Crown className="w-5 h-5 text-[#8C6B10] dark:text-[#D4AF37] absolute -top-2.5 -right-2.5 transform rotate-12 drop-shadow-md" />
          </div>
        </div>

        {/* Executive Prestige Titles & Description */}
        <div className="space-y-3 max-w-lg mx-auto">
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-[#D4AF37]/15 dark:bg-gradient-to-r dark:from-[#D4AF37]/15 dark:via-[#D4AF37]/25 dark:to-[#D4AF37]/15 text-[#7A5B00] dark:text-[#FFE58F] font-mono text-[10.5px] font-black uppercase tracking-[0.22em] border border-[#D4AF37]/60 dark:border-[#D4AF37]/40 shadow-xs">
            <Sparkles className="w-3.5 h-3.5 text-[#8C6B10] dark:text-[#D4AF37]" />
            <span>Bientôt disponible</span>
          </div>

          <h2 className="text-2xl sm:text-3xl font-black font-serif bg-clip-text text-transparent bg-gradient-to-r from-[#7A5B00] via-[#B8860B] to-[#5C4400] dark:from-[#FFE58F] dark:via-[#D4AF37] dark:to-[#AA7C11] tracking-tight leading-snug">
            {mod?.name || 'Nouvelle fonctionnalité'}
          </h2>

          <div className="w-16 h-0.5 mx-auto bg-gradient-to-r from-transparent via-[#D4AF37] to-transparent my-1" />

          <p className="text-xs sm:text-sm text-[#332E27] dark:text-gray-300 font-medium leading-relaxed font-sans max-w-md mx-auto px-2">
            {mod?.comingSoonMessage || reason || 'Ce service haute précision prépare son déploiement officiel. Nos équipes et algorithmes souverains finalisent les standards d\'excellence pour vous offrir une expérience d\'exception.'}
          </p>
        </div>

        {/* Single Prestigious Back Button - No Home button */}
        <div className="pt-2">
          {handleBackClick && (
            <button
              type="button"
              onClick={handleBackClick}
              className="relative before:absolute before:-inset-[7px] before:content-[''] inline-flex items-center gap-[4px] h-[30px] px-[10px] py-[4px] rounded-[10px] bg-[#FAF7F0] hover:bg-[#F2ECE0] border border-[#D4AF37] text-[#7A5B00] hover:text-black dark:bg-gradient-to-r dark:from-[#D4AF37]/20 dark:via-[#D4AF37]/10 dark:to-[#D4AF37]/20 dark:hover:from-[#D4AF37]/30 dark:hover:to-[#D4AF37]/30 dark:border-[#D4AF37]/60 dark:text-[#D4AF37] dark:hover:text-white text-[11px] leading-[14px] font-bold transition-all duration-300 shadow-sm active:scale-95 cursor-pointer"
            >
              <ArrowLeft className="w-[14px] h-[14px] text-[#8C6B10] dark:text-[#D4AF37] shrink-0" />
              <span>Retour</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  // 3. ERROR / FAULT STATE VIEW (FOR REGULAR CITIZENS)
  if (status === 'ERROR') {
    const handleBackClick = onBack || onGoHome;
    return (
      <div className="w-full min-h-[75vh] flex flex-col items-center justify-center p-6 text-center space-y-6 animate-in fade-in zoom-in-95 duration-300">
        <div className="relative">
          <div className="absolute -inset-4 rounded-full bg-rose-500/20 blur-2xl animate-pulse" />
          <div className="relative w-20 h-20 rounded-3xl bg-gradient-to-b from-rose-500/20 to-rose-950/40 border border-rose-500/40 flex items-center justify-center text-rose-400 shadow-2xl backdrop-blur-xl">
            <AlertTriangle className="w-10 h-10 animate-pulse" />
          </div>
        </div>

        <div className="space-y-3 max-w-md">
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-rose-500/10 text-rose-400 font-mono text-[10px] font-black uppercase tracking-[0.2em] border border-rose-500/30">
            <span>Incident technique</span>
          </div>

          <h2 className="text-2xl font-black font-serif text-transparent bg-clip-text bg-gradient-to-r from-rose-200 via-rose-400 to-rose-500 tracking-tight">
            {mod?.name || 'Module'} temporairement indisponible
          </h2>

          <p className="text-xs text-gray-300 dark:text-gray-300 leading-relaxed font-sans px-2">
            {reason || 'Une anomalie technique a été détectée sur ce composant. L\'équipe technique d\'AfriSOS procède actuellement aux vérifications et au rétablissement.'}
          </p>
        </div>

        <div className="pt-3">
          {handleBackClick && (
            <button
              type="button"
              onClick={handleBackClick}
              className="relative before:absolute before:-inset-[7px] before:content-[''] inline-flex items-center gap-[4px] h-[30px] px-[10px] py-[4px] rounded-[10px] bg-white/5 hover:bg-white/10 dark:bg-black/60 dark:hover:bg-black/80 border border-rose-500/40 text-rose-300 hover:text-rose-200 text-[11px] leading-[14px] font-bold transition-all duration-300 shadow-sm active:scale-95 cursor-pointer"
            >
              <ArrowLeft className="w-[14px] h-[14px] text-rose-400 shrink-0" />
              <span>Retour</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  // 4. INACTIVE / HIDDEN / RESTRICTED STATE VIEW (FOR REGULAR CITIZENS)
  const handleBackClick = onBack || onGoHome;
  return (
    <div className="w-full min-h-[75vh] flex flex-col items-center justify-center p-6 text-center space-y-6 animate-in fade-in zoom-in-95 duration-300">
      <div className="relative">
        <div className="absolute -inset-4 rounded-full bg-red-500/15 blur-2xl" />
        <div className="relative w-20 h-20 rounded-3xl bg-gradient-to-b from-red-500/20 to-red-950/40 border border-red-500/40 flex items-center justify-center text-red-400 shadow-2xl backdrop-blur-xl">
          <Lock className="w-10 h-10 text-red-400" />
        </div>
      </div>

      <div className="space-y-3 max-w-md">
        <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-red-500/10 text-red-400 font-mono text-[10px] font-black uppercase tracking-[0.2em] border border-red-500/30">
          <AlertTriangle className="w-3.5 h-3.5" />
          <span>Accès restreint</span>
        </div>

        <h2 className="text-2xl font-black font-serif text-transparent bg-clip-text bg-gradient-to-r from-red-200 via-red-400 to-red-500 tracking-tight">
          {mod?.name || 'Fonctionnalité désactivée'}
        </h2>

        <p className="text-xs text-gray-300 dark:text-gray-300 leading-relaxed font-sans px-2">
          {reason || 'Ce module est temporairement désactivé par l\'administration pour le public.'}
        </p>
      </div>

      <div className="pt-3">
        {handleBackClick && (
          <button
            type="button"
            onClick={handleBackClick}
            className="relative before:absolute before:-inset-[7px] before:content-[''] inline-flex items-center gap-[4px] h-[30px] px-[10px] py-[4px] rounded-[10px] bg-white/5 hover:bg-white/10 dark:bg-black/60 dark:hover:bg-black/80 border border-red-500/40 text-red-300 hover:text-red-200 text-[11px] leading-[14px] font-bold transition-all duration-300 shadow-sm active:scale-95 cursor-pointer"
          >
            <ArrowLeft className="w-[14px] h-[14px] text-red-400 shrink-0" />
            <span>Retour</span>
          </button>
        )}
      </div>
    </div>
  );
};
