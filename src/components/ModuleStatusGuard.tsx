import React from 'react';
import { 
  Wrench, 
  Sparkles, 
  ShieldAlert, 
  Lock, 
  ArrowLeft, 
  Home, 
  Clock, 
  AlertTriangle 
} from 'lucide-react';
import { useModuleRegistry } from '../context/ModuleRegistryContext';
import { ModuleStatus } from '../types/moduleRegistry';
import { AndroidBackButton } from './Navigation/AndroidBackButton';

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
  const { getModule, canAccessModule } = useModuleRegistry();
  const mod = getModule(moduleId);
  const { allowed, status, reason } = canAccessModule(moduleId);

  if (allowed && status === 'ACTIVE') {
    return <>{children}</>;
  }

  // 1. MAINTENANCE STATE VIEW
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

  // 2. COMING SOON STATE VIEW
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

  // 3. INACTIVE / HIDDEN / ACCESS RESTRICTED STATE VIEW
  return (
    <div className="w-full min-h-[70vh] flex flex-col items-center justify-center p-5 text-center space-y-5 animate-in fade-in duration-200">
      <div className="w-20 h-20 rounded-3xl bg-red-500/10 border-2 border-red-500/20 flex items-center justify-center text-red-500 shadow-xl">
        <Lock className="w-10 h-10" />
      </div>

      <div className="space-y-2 max-w-sm">
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-red-500/10 text-red-400 font-mono text-[11px] font-bold border border-red-500/20">
          <AlertTriangle className="w-3.5 h-3.5" />
          <span>ACCÈS NON AUTORISÉ</span>
        </div>

        <h2 className="text-lg font-black font-serif text-white light:text-[#171513]">
          {mod?.name || 'Fonctionnalité restreinte'}
        </h2>

        <p className="text-xs text-gray-400 light:text-[#6B6661] leading-relaxed">
          {reason || 'Ce module est désactivé ou vos privilèges ne permettent pas d\'y accéder.'}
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
