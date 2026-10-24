import React, { useState, useEffect, useRef } from 'react';
import { Download, X, Zap, WifiOff, Bell, Sparkles, Share, PlusSquare, Smartphone } from 'lucide-react';
import { AfriSOSLogo } from './branding/AfriSOSLogo';

export interface PwaInstallPromptProps {
  /** Délai en secondes avant affichage intelligent (défaut: 15s) */
  delaySeconds?: number;
  /** Déclenchement manuel si l'utilisateur consulte la carte ou effectue une action */
  forceTrigger?: boolean;
  /** Callback lors de l'installation effective */
  onInstalled?: () => void;
}

const DISMISS_KEY = 'afrisos_pwa_dismissed_until';
const DISMISS_DURATION_MS = 24 * 60 * 60 * 1000; // 24 heures de répit pour ne pas spammer

export const PwaInstallPrompt: React.FC<PwaInstallPromptProps> = ({
  delaySeconds = 15,
  forceTrigger = false,
  onInstalled
}) => {
  const [isVisible, setIsVisible] = useState(false);
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);
  const [isStandalone, setIsStandalone] = useState(false);
  const [isIos, setIsIos] = useState(false);
  const [showIosSteps, setShowIosSteps] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    // 1. Détection du mode autonome (PWA déjà installée)
    const inStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (navigator as any).standalone === true ||
      document.referrer.includes('android-app://');

    setIsStandalone(inStandalone);
    if (inStandalone) return;

    // 2. Détection iOS Safari
    const userAgent = window.navigator.userAgent.toLowerCase();
    const isAppleDevice = /iphone|ipad|ipod/.test(userAgent) && !(window as any).MSStream;
    setIsIos(isAppleDevice);

    // 3. Récupération de l'événement natif avant-montage (capturé dans main.tsx s'il existe)
    if ((window as any).deferredPWAInstallPrompt) {
      setDeferredPrompt((window as any).deferredPWAInstallPrompt);
    }

    // 4. Écouteurs de l'événement natif Chrome/Android
    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e);
      (window as any).deferredPWAInstallPrompt = e;
    };

    const handlePromptCaptured = () => {
      if ((window as any).deferredPWAInstallPrompt) {
        setDeferredPrompt((window as any).deferredPWAInstallPrompt);
      }
    };

    const handleAppInstalled = () => {
      setIsVisible(false);
      setDeferredPrompt(null);
      (window as any).deferredPWAInstallPrompt = null;
      if (onInstalled) onInstalled();
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('pwa-prompt-captured', handlePromptCaptured);
    window.addEventListener('appinstalled', handleAppInstalled);

    // 5. Déclenchement intelligent : vérification du délai et du répit 24h
    const dismissedUntil = localStorage.getItem(DISMISS_KEY);
    const now = Date.now();
    const isCooldownActive = dismissedUntil && Number(dismissedUntil) > now;

    if (!isCooldownActive) {
      timerRef.current = window.setTimeout(() => {
        setIsVisible(true);
      }, delaySeconds * 1000);
    }

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('pwa-prompt-captured', handlePromptCaptured);
      window.removeEventListener('appinstalled', handleAppInstalled);
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
    };
  }, [delaySeconds, onInstalled]);

  // Déclenchement forcé (ex: suite à consultation de la carte ou clic menu)
  useEffect(() => {
    if (forceTrigger && !isStandalone) {
      setIsVisible(true);
    }
  }, [forceTrigger, isStandalone]);

  // Si l'application est déjà lancée en mode autonome PWA, ne rien afficher
  if (isStandalone || !isVisible) {
    return null;
  }

  const handleInstallClick = async () => {
    if (deferredPrompt) {
      try {
        await deferredPrompt.prompt();
        const choice = await deferredPrompt.userChoice;
        if (choice && choice.outcome === 'accepted') {
          setIsVisible(false);
          setDeferredPrompt(null);
          (window as any).deferredPWAInstallPrompt = null;
          if (onInstalled) onInstalled();
        }
      } catch (err) {
        console.warn('[PwaInstallPrompt] Erreur lors du déclenchement du prompt PWA:', err);
      }
    } else if (isIos) {
      setShowIosSteps(true);
    } else {
      // Navigateur sans beforeinstallprompt disponible (ex: Firefox ou Chrome dans iframe)
      // On guide l'utilisateur
      setIsVisible(false);
    }
  };

  const handleDismissLater = () => {
    setIsVisible(false);
    // Enregistrement d'un répit de 24h pour respecter le confort du citoyen
    try {
      localStorage.setItem(DISMISS_KEY, String(Date.now() + DISMISS_DURATION_MS));
    } catch (_) {}
  };

  return (
    <div 
      data-desktop-overlay="true"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 dark:bg-black/75 backdrop-blur-sm p-0 sm:p-4 animate-in fade-in duration-200"
      onClick={handleDismissLater}
    >
      {/* TIROIR BOTTOM SHEET GLASSMORPHISM */}
      <div
        className="w-full max-w-md bg-[#0A0D14]/95 dark:bg-[#0A0D14]/95 light:bg-[#FFFDF8]/98 backdrop-blur-2xl border-t sm:border border-[#D4AF37]/50 light:border-[#D4AF37]/60 rounded-t-3xl sm:rounded-3xl shadow-[0_-15px_50px_rgba(0,0,0,0.8)] p-5 sm:p-6 text-[#171513] dark:text-white flex flex-col space-y-4 animate-in slide-in-from-bottom duration-300 relative"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Poignée de glissement tactile (Android / iOS feel) */}
        <div className="w-12 h-1.5 bg-[#D4AF37]/40 rounded-full mx-auto -mt-1 mb-1" />

        {/* En-tête : Logo & Titre Pédagogique Nouchi */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="p-1 rounded-2xl bg-[#070B14] border border-[#D4AF37]/40 shadow-md">
              <AfriSOSLogo variant="symbol" size="sm" showTagline={false} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-base sm:text-lg font-black font-serif tracking-tight text-[#171513] dark:text-white">
                  Garde AfriSOS sous la main, Boss !
                </span>
              </div>
              <p className="text-xs text-[#57524D] dark:text-slate-300 leading-snug mt-0.5">
                Installe l'application en 1 clic sur ton téléphone. Zéro store, zéro perte de temps.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleDismissLater}
            aria-label="Fermer pour l'instant"
            className="p-1.5 rounded-full text-gray-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Les 3 Avantages Essentiels (Puces pédagogiques) */}
        <div className="space-y-2.5 pt-1">
          <div className="flex items-start gap-3 p-2.5 rounded-2xl bg-white/5 light:bg-amber-500/5 border border-white/10 light:border-amber-500/20">
            <div className="p-2 rounded-xl bg-amber-500/10 text-[#D4AF37] shrink-0 mt-0.5">
              <Zap className="w-4 h-4" />
            </div>
            <div>
              <p className="text-xs font-bold text-[#171513] dark:text-white">
                Ultra rapide & sans store
              </p>
              <p className="text-[11px] text-[#57524D] dark:text-slate-400 leading-tight">
                S'ouvre instantanément en plein écran depuis ton bureau comme une vraie appli native.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3 p-2.5 rounded-2xl bg-white/5 light:bg-amber-500/5 border border-white/10 light:border-amber-500/20">
            <div className="p-2 rounded-xl bg-blue-500/10 text-blue-400 shrink-0 mt-0.5">
              <WifiOff className="w-4 h-4" />
            </div>
            <div>
              <p className="text-xs font-bold text-[#171513] dark:text-white">
                Accès secours 100% hors-ligne
              </p>
              <p className="text-[11px] text-[#57524D] dark:text-slate-400 leading-tight">
                Consulte tes numéros d'urgence et active le SOS même sans forfait internet ni connexion.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3 p-2.5 rounded-2xl bg-white/5 light:bg-amber-500/5 border border-white/10 light:border-amber-500/20">
            <div className="p-2 rounded-xl bg-red-500/10 text-red-400 shrink-0 mt-0.5">
              <Bell className="w-4 h-4" />
            </div>
            <div>
              <p className="text-xs font-bold text-[#171513] dark:text-white">
                Alertes & SOS prioritaires
              </p>
              <p className="text-[11px] text-[#57524D] dark:text-slate-400 leading-tight">
                Reçois en direct les avertissements de sécurité et de blocage routier de ton secteur.
              </p>
            </div>
          </div>
        </div>

        {/* Guide d'installation spécial iOS Safari si nécessaire */}
        {showIosSteps && (
          <div className="p-3 rounded-2xl bg-amber-500/15 border border-amber-500/40 text-xs space-y-1.5 animate-in fade-in">
            <p className="font-bold text-[#D4AF37] flex items-center gap-1.5">
              <Smartphone className="w-4 h-4" /> Installation sur iPhone / iPad :
            </p>
            <ol className="list-decimal list-inside space-y-1 text-slate-300 light:text-slate-700 text-[11px]">
              <li>Touche le bouton <strong className="text-white">Partager</strong> (<Share className="w-3.5 h-3.5 inline mx-0.5" />) en bas de Safari.</li>
              <li>Fais défiler et sélectionne <strong className="text-white">« Sur l'écran d'accueil »</strong> (<PlusSquare className="w-3.5 h-3.5 inline mx-0.5" />).</li>
              <li>Appuie sur <strong className="text-white">Ajouter</strong> en haut à droite.</li>
            </ol>
          </div>
        )}

        {/* Boutons d'Action Principaux */}
        <div className="pt-2 flex flex-col gap-2">
          <button
            type="button"
            onClick={handleInstallClick}
            className="w-full py-3.5 px-5 rounded-2xl bg-gradient-to-r from-[#D4AF37] via-[#E2C365] to-[#D4AF37] hover:from-[#c29f30] hover:to-[#c29f30] text-slate-950 font-black text-sm tracking-wide shadow-[0_4px_20px_rgba(212,175,55,0.35)] flex items-center justify-center gap-2 transition-all active:scale-98 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Installer l'application maintenant</span>
          </button>

          <button
            type="button"
            onClick={handleDismissLater}
            className="w-full py-2.5 px-4 text-xs font-semibold text-gray-400 hover:text-white light:hover:text-black transition-colors cursor-pointer text-center"
          >
            Plus tard, me le rappeler demain
          </button>
        </div>
      </div>
    </div>
  );
};

export default PwaInstallPrompt;
