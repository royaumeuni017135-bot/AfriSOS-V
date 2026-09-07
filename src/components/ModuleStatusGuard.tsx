import React, { useState } from 'react';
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
  Sliders
} from 'lucide-react';
import { useModuleRegistry } from '../context/ModuleRegistryContext';
import { ModuleStatus } from '../types/moduleRegistry';

interface ModuleStatusGuardProps {
  moduleId: string;
  onBack?: () => void;
  onGoHome?: () => void;
  children: React.ReactNode;
}

export const ModuleStatusGuard: React.FC<ModuleStatusGuardProps> = ({
  moduleId,
  onBack,
  onGoHome,
  children
}) => {
  const { getModule, canAccessModule, isSuperFounder, setModuleStatus } = useModuleRegistry();
  const mod = getModule(moduleId);
  const { allowed, status, reason } = canAccessModule(moduleId);
  const [isUpdating, setIsUpdating] = useState(false);

  // If the module is ACTIVE and allowed for normal citizens, render directly
  if (allowed && status === 'ACTIVE') {
    return <>{children}</>;
  }

  // SUPER FOUNDER INSPECTION MODE (jhs.kmj7@gmail.com):
  // Gives total visibility of the module interface with a persistent state banner & instant control
  if (isSuperFounder) {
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
      <div className="w-full flex flex-col flex-1">
        {/* Founder Real-State Indicator Banner & Quick Control */}
        <div className={`sticky top-0 z-30 px-3.5 py-2 border-b backdrop-blur-md flex flex-wrap items-center justify-between gap-2 text-xs shadow-lg ${statusBg}`}>
          <div className="flex items-center gap-2 min-w-0">
            <Crown className="w-4 h-4 text-[#D4AF37] shrink-0" />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="font-black text-[11px] tracking-wide uppercase text-[#D4AF37]">Mode Inspection Fondateur</span>
                <span className={`text-[9px] font-mono font-black px-1.5 py-0.2 rounded border uppercase ${badgeColor}`}>
                  Citoyens : {statusLabel}
                </span>
              </div>
              <p className="text-[10px] opacity-90 truncate max-w-md">
                {mod?.name || moduleId} — Vous visualisez ce module en accès souverain.
              </p>
            </div>
          </div>

          {/* Quick status selector for Founder */}
          <div className="flex items-center gap-1.5 shrink-0">
            <label className="text-[9px] font-mono text-gray-300 font-bold hidden sm:inline-block">
              Modifier statut :
            </label>
            <select
              value={status}
              disabled={isUpdating}
              onChange={(e) => handleQuickStatusChange(e.target.value as ModuleStatus)}
              className="bg-black/60 border border-white/20 text-white font-mono text-[10px] font-bold rounded-lg px-2 py-1 focus:outline-none focus:border-[#D4AF37] cursor-pointer"
            >
              <option value="ACTIVE" className="bg-black text-green-400">ACTIF (Citoyens)</option>
              <option value="INACTIVE" className="bg-black text-red-400">DÉSACTIVÉ</option>
              <option value="MAINTENANCE" className="bg-black text-amber-400">MAINTENANCE</option>
              <option value="COMING_SOON" className="bg-black text-[#D4AF37]">BIENTÔT DISPONIBLE</option>
              <option value="HIDDEN" className="bg-black text-gray-400">MASQUÉ</option>
              <option value="ERROR" className="bg-black text-rose-500">ERREUR TECHNIQUE</option>
            </select>
          </div>
        </div>

        {/* Live module rendering */}
        <div className="flex-1 w-full">
          {children}
        </div>
      </div>
    );
  }

  // 1. MAINTENANCE STATE VIEW (FOR REGULAR CITIZENS)
  if (status === 'MAINTENANCE') {
    return (
      <div className="w-full min-h-[70vh] flex flex-col items-center justify-center p-5 text-center space-y-5 animate-in fade-in duration-200">
        <div className="w-20 h-20 rounded-3xl bg-amber-500/15 border-2 border-amber-500/30 flex items-center justify-center text-amber-500 shadow-xl">
          <Wrench className="w-10 h-10 animate-bounce" />
        </div>

        <div className="space-y-2 max-w-sm">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/10 text-amber-500 font-mono text-[11px] font-bold border border-amber-500/20">
            <Clock className="w-3.5 h-3.5" />
            <span>MAINTENANCE EN COURS</span>
          </div>

          <h2 className="text-lg font-black font-serif text-white light:text-[#171513]">
            {mod?.name || 'Module'} temporairement indisponible
          </h2>

          <p className="text-xs text-gray-400 light:text-[#6B6661] leading-relaxed">
            {mod?.maintenanceMessage || reason || 'Nos équipes techniques effectuent une mise à niveau pour améliorer la fiabilité et la sécurité.'}
          </p>
        </div>

        <div className="flex items-center gap-3 pt-2">
          {onBack && (
            <button
              onClick={onBack}
              className="px-5 py-3 rounded-2xl bg-white/5 light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] text-xs font-bold text-gray-200 light:text-[#171513] flex items-center gap-2 hover:border-[#D4AF37] active:scale-95 transition-all min-h-[44px]"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Retour</span>
            </button>
          )}

          {onGoHome && (
            <button
              onClick={onGoHome}
              className="px-5 py-3 rounded-2xl bg-[#D4AF37] text-black text-xs font-black flex items-center gap-2 hover:bg-[#E6C65A] active:scale-95 transition-all min-h-[44px]"
            >
              <Home className="w-4 h-4" />
              <span>Accueil</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  // 2. COMING SOON STATE VIEW (FOR REGULAR CITIZENS)
  if (status === 'COMING_SOON') {
    return (
      <div className="w-full min-h-[70vh] flex flex-col items-center justify-center p-5 text-center space-y-5 animate-in fade-in duration-200">
        <div className="w-20 h-20 rounded-3xl bg-[#D4AF37]/15 border-2 border-[#D4AF37]/40 flex items-center justify-center text-[#D4AF37] shadow-xl">
          <Sparkles className="w-10 h-10 animate-pulse" />
        </div>

        <div className="space-y-2 max-w-sm">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#D4AF37]/10 text-[#D4AF37] font-mono text-[11px] font-bold border border-[#D4AF37]/30">
            <span>BIENTÔT DISPONIBLE</span>
          </div>

          <h2 className="text-lg font-black font-serif text-white light:text-[#171513]">
            {mod?.name || 'Nouvelle fonctionnalité'}
          </h2>

          <p className="text-xs text-gray-400 light:text-[#6B6661] leading-relaxed">
            {mod?.comingSoonMessage || reason || 'Ce service est actuellement en cours de déploiement et sera accessible très prochainement.'}
          </p>
        </div>

        <div className="flex items-center gap-3 pt-2">
          {onBack && (
            <button
              onClick={onBack}
              className="px-5 py-3 rounded-2xl bg-white/5 light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] text-xs font-bold text-gray-200 light:text-[#171513] flex items-center gap-2 hover:border-[#D4AF37] active:scale-95 transition-all min-h-[44px]"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Retour</span>
            </button>
          )}

          {onGoHome && (
            <button
              onClick={onGoHome}
              className="px-5 py-3 rounded-2xl bg-[#D4AF37] text-black text-xs font-black flex items-center gap-2 hover:bg-[#E6C65A] active:scale-95 transition-all min-h-[44px]"
            >
              <Home className="w-4 h-4" />
              <span>Accueil</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  // 3. ERROR / FAULT STATE VIEW (FOR REGULAR CITIZENS)
  if (status === 'ERROR') {
    return (
      <div className="w-full min-h-[70vh] flex flex-col items-center justify-center p-5 text-center space-y-5 animate-in fade-in duration-200">
        <div className="w-20 h-20 rounded-3xl bg-rose-500/15 border-2 border-rose-500/40 flex items-center justify-center text-rose-500 shadow-xl">
          <AlertTriangle className="w-10 h-10 animate-pulse" />
        </div>

        <div className="space-y-2 max-w-sm">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-rose-500/10 text-rose-400 font-mono text-[11px] font-bold border border-rose-500/30">
            <span>INCIDENT TECHNIQUE</span>
          </div>

          <h2 className="text-lg font-black font-serif text-white light:text-[#171513]">
            {mod?.name || 'Module'} temporairement indisponible
          </h2>

          <p className="text-xs text-gray-400 light:text-[#6B6661] leading-relaxed">
            {reason || 'Une anomalie technique a été détectée sur ce composant. L\'équipe technique d\'AfriSOS procède actuellement aux vérifications et au rétablissement.'}
          </p>
        </div>

        <div className="flex items-center gap-3 pt-2">
          {onBack && (
            <button
              onClick={onBack}
              className="px-5 py-3 rounded-2xl bg-white/5 light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] text-xs font-bold text-gray-200 light:text-[#171513] flex items-center gap-2 hover:border-[#D4AF37] active:scale-95 transition-all min-h-[44px]"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Retour</span>
            </button>
          )}

          {onGoHome && (
            <button
              onClick={onGoHome}
              className="px-5 py-3 rounded-2xl bg-[#D4AF37] text-black text-xs font-black flex items-center gap-2 hover:bg-[#E6C65A] active:scale-95 transition-all min-h-[44px]"
            >
              <Home className="w-4 h-4" />
              <span>Accueil</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  // 4. INACTIVE / HIDDEN / RESTRICTED STATE VIEW (FOR REGULAR CITIZENS)
  return (
    <div className="w-full min-h-[70vh] flex flex-col items-center justify-center p-5 text-center space-y-5 animate-in fade-in duration-200">
      <div className="w-20 h-20 rounded-3xl bg-red-500/10 border-2 border-red-500/20 flex items-center justify-center text-red-500 shadow-xl">
        <Lock className="w-10 h-10" />
      </div>

      <div className="space-y-2 max-w-sm">
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-red-500/10 text-red-400 font-mono text-[11px] font-bold border border-red-500/20">
          <AlertTriangle className="w-3.5 h-3.5" />
          <span>ACCÈS RESTREINT</span>
        </div>

        <h2 className="text-lg font-black font-serif text-white light:text-[#171513]">
          {mod?.name || 'Fonctionnalité désactivée'}
        </h2>

        <p className="text-xs text-gray-400 light:text-[#6B6661] leading-relaxed">
          {reason || 'Ce module est désactivé par l\'administration pour les citoyens.'}
        </p>
      </div>

      <div className="flex items-center gap-3 pt-2">
        {onBack && (
          <button
            onClick={onBack}
            className="px-5 py-3 rounded-2xl bg-white/5 light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] text-xs font-bold text-gray-200 light:text-[#171513] flex items-center gap-2 hover:border-[#D4AF37] active:scale-95 transition-all min-h-[44px]"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Retour</span>
          </button>
        )}

        {onGoHome && (
          <button
            onClick={onGoHome}
            className="px-5 py-3 rounded-2xl bg-[#D4AF37] text-black text-xs font-black flex items-center gap-2 hover:bg-[#E6C65A] active:scale-95 transition-all min-h-[44px]"
          >
            <Home className="w-4 h-4" />
            <span>Accueil</span>
          </button>
        )}
      </div>
    </div>
  );
};
