import React, { useState, useEffect } from 'react';
import { Download, ExternalLink, Smartphone, X, CheckCircle2, ChevronDown, ChevronUp, Sparkles, Monitor } from 'lucide-react';
import {
  isStandaloneModeSync,
  isPwaInstallDismissedSync,
  dismissPwaInstallPermanently,
  PWA_DISMISS_SYNC_EVENT
} from '../utils/pwa';

interface PwaInstallBannerProps {
  deferredPrompt: any;
  onInstall: () => void;
  isReady?: boolean;
}

const BANNER_DISPLAY_DELAY_MS = 2500;

export const PwaInstallBanner: React.FC<PwaInstallBannerProps> = ({
  deferredPrompt,
  onInstall,
  isReady = false
}) => {
  const [dismissed, setDismissed] = useState<boolean>(() => isPwaInstallDismissedSync());
  const [showInstructions, setShowInstructions] = useState(false);
  const [isIframe, setIsIframe] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return window.self !== window.top;
    } catch {
      return true;
    }
  });
  const [isStandalone, setIsStandalone] = useState<boolean>(() => isStandaloneModeSync());
  const [isDelayElapsed, setIsDelayElapsed] = useState(false);

  useEffect(() => {
    try {
      setIsIframe(window.self !== window.top);
    } catch {
      setIsIframe(true);
    }

    const standalone = isStandaloneModeSync();
    setIsStandalone(standalone);
    if (standalone || isPwaInstallDismissedSync()) {
      setDismissed(true);
    }

    const handleDismissSync = () => {
      setDismissed(true);
    };

    window.addEventListener(PWA_DISMISS_SYNC_EVENT, handleDismissSync);
    return () => {
      window.removeEventListener(PWA_DISMISS_SYNC_EVENT, handleDismissSync);
    };
  }, []);

  useEffect(() => {
    if (!isReady || dismissed || isStandalone) {
      setIsDelayElapsed(false);
      return;
    }

    const timer = window.setTimeout(() => {
      if (!isPwaInstallDismissedSync() && !isStandaloneModeSync()) {
        setIsDelayElapsed(true);
      }
    }, BANNER_DISPLAY_DELAY_MS);

    return () => window.clearTimeout(timer);
  }, [isReady, dismissed, isStandalone]);

  const handleDismiss = () => {
    dismissPwaInstallPermanently();
    setDismissed(true);
  };

  if (dismissed || isStandalone || !isReady || !isDelayElapsed) return null;

  const handleOpenNewTab = () => {
    window.open(window.location.href, '_blank');
  };

  return (
    <div className="w-full bg-gradient-to-r from-[#17130A] via-[#1A1A1A] to-[#000000] light:from-[#FAF7F0] light:via-[#FFFFFF] light:to-[#FAF7F0] border-b-2 border-[#D4AF37] px-3.5 py-2.5 text-[#171513] dark:text-white shadow-xl relative z-40 animate-in slide-in-from-top duration-300">
      <div className="max-w-lg mx-auto flex items-center justify-between gap-2">
        
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-[#D4AF37] to-[#F5D061] text-black flex items-center justify-center shrink-0 shadow-md">
            <Smartphone className="w-5 h-5 font-bold" />
          </div>

          <div className="truncate">
            <div className="flex items-center gap-1.5">
              <span className="font-extrabold text-xs text-[#171513] dark:text-white truncate font-serif">
                Installer AfriSOS PWA
              </span>
              <span className="px-1.5 py-0.2 rounded-full bg-[#D4AF37]/20 text-[#D4AF37] text-[9px] font-mono font-bold uppercase border border-[#D4AF37]/30">
                Chrome App
              </span>
            </div>
            <p className="text-[10px] text-gray-300 light:text-[#57524D] truncate">
              {isIframe 
                ? 'Nécessite l\'ouverture hors du cadre pour Chrome' 
                : 'Accès hors-ligne & notifications d\'urgence instantanées'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {/* If inside iframe: must open in new tab for Chrome PWA install trigger */}
          {isIframe ? (
            <button
              onClick={handleOpenNewTab}
              className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#F5D061] text-black font-extrabold text-xs flex items-center gap-1 hover:brightness-110 transition-all shadow-md active:scale-95"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Ouvrir Onglet</span>
            </button>
          ) : deferredPrompt ? (
            <button
              onClick={onInstall}
              className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#F5D061] text-black font-extrabold text-xs flex items-center gap-1 hover:brightness-110 transition-all shadow-md active:scale-95"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Installer</span>
            </button>
          ) : (
            <button
              onClick={() => setShowInstructions(!showInstructions)}
              className="px-2.5 py-1.5 rounded-xl bg-gray-800 light:bg-[#FAF7F0] border border-gray-700 light:border-[#E5E0D5] text-gray-200 light:text-[#171513] text-xs font-bold flex items-center gap-1 hover:bg-gray-700 light:hover:bg-[#E5E0D5]"
            >
              <span>Guide</span>
              {showInstructions ? <ChevronUp className="w-3 h-3 text-[#D4AF37]" /> : <ChevronDown className="w-3 h-3 text-[#D4AF37]" />}
            </button>
          )}

          <button
            onClick={handleDismiss}
            className="p-1.5 rounded-lg text-gray-400 light:text-[#6B6661] hover:text-white light:hover:text-black hover:bg-gray-800 light:hover:bg-[#E5E0D5]"
            title="Masquer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

      </div>

      {/* Manual Installation Instructions Accordion */}
      {showInstructions && !isIframe && (
        <div className="mt-2.5 pt-2.5 border-t border-gray-800 light:border-[#E5E0D5] max-w-lg mx-auto text-xs space-y-2 animate-in fade-in duration-200">
          <p className="text-gray-300 light:text-[#57524D] font-medium text-[11px]">
            Pour installer l'application PWA directement dans votre navigateur :
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[10px] font-mono">
            <div className="p-2 rounded-xl bg-black/60 light:bg-black/5 border border-gray-800 light:border-[#E5E0D5] space-y-1">
              <span className="text-[#D4AF37] font-bold block">🌐 Chrome (Android / Desktop) :</span>
              <p className="text-gray-300 light:text-[#57524D]">1. Cliquez sur le menu <strong>⋮ (3 points)</strong> en haut à droite.</p>
              <p className="text-gray-300 light:text-[#57524D]">2. Choisissez <strong>"Installer l'application"</strong> ou <strong>"Ajouter à l'écran d'accueil"</strong>.</p>
            </div>
            <div className="p-2 rounded-xl bg-black/60 light:bg-black/5 border border-gray-800 light:border-[#E5E0D5] space-y-1">
              <span className="text-[#D4AF37] font-bold block">📱 Safari (iOS) :</span>
              <p className="text-gray-300 light:text-[#57524D]">1. Appuyez sur le bouton <strong>Partager (Carré + Flèche)</strong>.</p>
              <p className="text-gray-300 light:text-[#57524D]">2. Sélectionnez <strong>"Sur l'écran d'accueil"</strong>.</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
