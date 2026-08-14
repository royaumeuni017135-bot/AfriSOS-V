import React, { useState } from 'react';
import { 
  X, 
  Settings, 
  Sun, 
  Moon, 
  ShieldCheck, 
  Crown, 
  Copy, 
  Check, 
  Key, 
  Bell, 
  RefreshCw, 
  Download, 
  ExternalLink, 
  Info, 
  Globe, 
  Smartphone,
  CheckCircle2,
  Sliders,
  Terminal
} from 'lucide-react';

import { ThemeMode } from '../utils/storage';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  theme: ThemeMode;
  onSelectTheme: (mode: ThemeMode) => void;
  onOpenFounderDashboard?: () => void;
  deferredPrompt?: any;
  onInstallPwa?: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  onClose,
  theme,
  onSelectTheme,
  onOpenFounderDashboard,
  deferredPrompt,
  onInstallPwa
}) => {
  const [copiedDomain, setCopiedDomain] = useState<string | null>(null);
  const [soundAlerts, setSoundAlerts] = useState(true);
  const [hapticFeedback, setHapticFeedback] = useState(true);
  const [cacheCleared, setCacheCleared] = useState(false);

  if (!isOpen) return null;

  const currentDevUrl = window.location.origin;
  const currentHostname = window.location.hostname;

  const handleCopyDomain = (domain: string) => {
    navigator.clipboard.writeText(domain);
    setCopiedDomain(domain);
    setTimeout(() => setCopiedDomain(null), 2500);
  };

  const handleClearCache = () => {
    if ('caches' in window) {
      caches.keys().then((names) => {
        names.forEach((name) => caches.delete(name));
      });
    }
    setCacheCleared(true);
    setTimeout(() => setCacheCleared(false), 3000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-200">
      <div 
        className="w-full max-w-lg bg-[#0A0A0A] light:bg-[#FFFFFF] text-white light:text-[#171513] border border-gray-800 light:border-[#E5E0D5] rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        
        {/* Header */}
        <div className="p-4 bg-[#101010] light:bg-[#FAF7F0] border-b border-gray-800 light:border-[#E5E0D5] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-white/5 light:bg-[#EFECE3] border border-white/10 light:border-[#E5E0D5] text-[#D4AF37]">
              <Settings className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-black font-serif tracking-wide text-white light:text-[#171513]">
                Paramètres & Configuration
              </h2>
              <p className="text-[11px] text-gray-400 light:text-[#6B6661]">
                AfriSOS v1.0 • Préférences & Connexions
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 rounded-full bg-gray-800/80 light:bg-[#EFECE3] text-gray-400 light:text-[#171513] hover:text-white light:hover:text-black transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">

          {/* 1. Apparence & Thème */}
          <div className="p-3.5 rounded-2xl bg-[#101010] light:bg-[#F5F2EB] border border-gray-800 light:border-[#E5E0D5] space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-[#D4AF37] light:text-[#A98720] flex items-center gap-1.5">
                <Sliders className="w-4 h-4" />
                <span>APPARENCE</span>
              </span>
              <span className="text-[10px] text-gray-400 light:text-[#6B6661] font-mono">
                {theme === 'dark' ? '● Noir Premium' : theme === 'light' ? '○ Ivoire Premium' : '⚙️ Système'}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              <button
                onClick={() => onSelectTheme('dark')}
                className={`p-2.5 rounded-xl border flex flex-col items-center justify-center gap-1 transition-all text-center ${
                  theme === 'dark' 
                    ? 'bg-[#151515] border-[#D4AF37] text-white shadow-md font-bold' 
                    : 'bg-black/20 light:bg-[#FFFFFF] border-gray-800 light:border-[#E5E0D5] text-gray-400 light:text-[#6B6661] hover:text-white light:hover:text-[#171513]'
                }`}
              >
                <div className="flex items-center gap-1">
                  <Moon className="w-3.5 h-3.5 text-[#D4AF37]" />
                  <span className="text-[11px] font-bold">Noir Premium</span>
                </div>
                {theme === 'dark' && <Check className="w-3.5 h-3.5 text-[#D4AF37]" />}
              </button>

              <button
                onClick={() => onSelectTheme('light')}
                className={`p-2.5 rounded-xl border flex flex-col items-center justify-center gap-1 transition-all text-center ${
                  theme === 'light' 
                    ? 'bg-white border-[#D4AF37] text-[#171513] shadow-md font-bold' 
                    : 'bg-black/20 light:bg-[#FFFFFF] border-gray-800 light:border-[#E5E0D5] text-gray-400 light:text-[#6B6661] hover:text-white light:hover:text-[#171513]'
                }`}
              >
                <div className="flex items-center gap-1">
                  <Sun className="w-3.5 h-3.5 text-[#D4AF37]" />
                  <span className="text-[11px] font-bold">Ivoire Premium</span>
                </div>
                {theme === 'light' && <Check className="w-3.5 h-3.5 text-[#D4AF37]" />}
              </button>

              <button
                onClick={() => onSelectTheme('system')}
                className={`p-2.5 rounded-xl border flex flex-col items-center justify-center gap-1 transition-all text-center ${
                  theme === 'system' 
                    ? 'bg-[#151515] light:bg-[#FFFFFF] border-[#D4AF37] text-white light:text-[#171513] shadow-md font-bold' 
                    : 'bg-black/20 light:bg-[#FFFFFF] border-gray-800 light:border-[#E5E0D5] text-gray-400 light:text-[#6B6661] hover:text-white light:hover:text-[#171513]'
                }`}
              >
                <div className="flex items-center gap-1">
                  <Settings className="w-3.5 h-3.5 text-gray-400" />
                  <span className="text-[11px] font-bold">Système</span>
                </div>
                {theme === 'system' && <Check className="w-3.5 h-3.5 text-[#D4AF37]" />}
              </button>
            </div>
          </div>

          {/* 2. Firebase & Authorised Domains Guide */}
          <div className="p-3.5 rounded-2xl bg-[#121212] light:bg-gray-50 border border-[#D4AF37]/30 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-xs font-bold uppercase text-[#D4AF37]">
                <ShieldCheck className="w-4 h-4" />
                <span>Connexion Google Firebase (Domaines Autorisés)</span>
              </div>
              <span className="text-[9px] font-mono font-bold bg-emerald-500/20 text-emerald-400 px-2 py-0.5 rounded-full border border-emerald-500/30">
                SSL / HTTPS
              </span>
            </div>

            <p className="text-xs text-gray-300 light:text-gray-700 leading-relaxed">
              Pour activer la connexion Google dans cet environnement de travail, vous devez autoriser le domaine ci-dessous dans votre console Firebase.
            </p>

            <div className="space-y-2">
              <div className="p-2.5 rounded-xl bg-black/60 light:bg-gray-100 border border-gray-800 light:border-gray-300 flex items-center justify-between gap-2">
                <div className="truncate">
                  <span className="text-[10px] text-gray-400 block font-mono">Domaine actuel détecté :</span>
                  <span className="text-xs font-mono font-bold text-[#D4AF37] truncate block">{currentHostname}</span>
                </div>
                <button
                  onClick={() => handleCopyDomain(currentHostname)}
                  className="px-3 py-1.5 rounded-lg bg-[#D4AF37] text-black font-extrabold text-[11px] shrink-0 hover:bg-[#F3C649] flex items-center gap-1"
                >
                  {copiedDomain === currentHostname ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedDomain === currentHostname ? 'Copié !' : 'Copier'}</span>
                </button>
              </div>

              {/* Instructions steps */}
              <div className="p-2.5 rounded-xl bg-black/40 light:bg-gray-100/80 border border-gray-800 text-[11px] text-gray-300 light:text-gray-700 space-y-1">
                <span className="font-bold text-white light:text-gray-900 block text-xs">Étapes d'activation dans Firebase Console :</span>
                <ol className="list-decimal list-inside space-y-1 pl-1 text-[11px] leading-snug">
                  <li>Ouvrez votre <strong className="text-[#D4AF37]">Console Firebase</strong>.</li>
                  <li>Allez dans <strong>Authentication</strong> &gt; Onglet <strong>Settings (Paramètres)</strong>.</li>
                  <li>Faites défiler jusqu'à <strong>Authorized domains (Domaines autorisés)</strong>.</li>
                  <li>Cliquez sur <strong>Ajouter un domaine</strong> et collez le domaine ci-dessus.</li>
                </ol>
              </div>
            </div>
          </div>

          {/* 3. Super Founder Quick Access */}
          {onOpenFounderDashboard && (
            <div className="p-3.5 rounded-2xl bg-gradient-to-r from-[#1F190B] to-[#121212] border border-[#D4AF37] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-[#D4AF37]/20 text-[#D4AF37]">
                  <Crown className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="text-xs font-bold text-white">Espace Administrateur Fondateur</h4>
                  <p className="text-[10px] text-[#D4AF37] font-mono">Privilèges Suprêmes Activés</p>
                </div>
              </div>

              <button
                onClick={() => {
                  onClose();
                  onOpenFounderDashboard();
                }}
                className="px-3 py-2 rounded-xl bg-[#D4AF37] text-black font-extrabold text-xs hover:bg-[#F3C649] transition-all shadow-md shrink-0"
              >
                Ouvrir
              </button>
            </div>
          )}

          {/* 4. Notifications & Audio Preferences */}
          <div className="p-3.5 rounded-2xl bg-[#121212] light:bg-gray-50 border border-gray-800 light:border-gray-200 space-y-2.5">
            <span className="text-xs font-bold uppercase tracking-wider text-[#D4AF37] flex items-center gap-1.5">
              <Bell className="w-4 h-4" />
              <span>Signaux & Alertes Sonores</span>
            </span>

            <div className="space-y-2">
              <div className="flex items-center justify-between p-2 rounded-xl bg-black/40 light:bg-gray-100 text-xs">
                <span>Alertes sonores d'urgence SOS</span>
                <input
                  type="checkbox"
                  checked={soundAlerts}
                  onChange={(e) => setSoundAlerts(e.target.checked)}
                  className="w-4 h-4 accent-[#D4AF37]"
                />
              </div>

              <div className="flex items-center justify-between p-2 rounded-xl bg-black/40 light:bg-gray-100 text-xs">
                <span>Rétroaction haptique (Vibrations)</span>
                <input
                  type="checkbox"
                  checked={hapticFeedback}
                  onChange={(e) => setHapticFeedback(e.target.checked)}
                  className="w-4 h-4 accent-[#D4AF37]"
                />
              </div>
            </div>
          </div>

          {/* 5. PWA & Cache Management */}
          <div className="p-3.5 rounded-2xl bg-[#121212] light:bg-gray-50 border border-gray-800 light:border-gray-200 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-[#D4AF37] flex items-center gap-1.5">
                <Smartphone className="w-4 h-4" />
                <span>Application PWA Chrome</span>
              </span>
              <span className="text-[9px] font-mono font-bold bg-emerald-500/20 text-emerald-400 px-2 py-0.5 rounded-full border border-emerald-500/30">
                Service Worker Actif
              </span>
            </div>

            {/* Iframe Notice for Chrome */}
            {window.self !== window.top && (
              <div className="p-2.5 rounded-xl bg-[#20180B] border border-[#D4AF37]/50 text-[11px] text-[#D4AF37] space-y-1.5">
                <p className="font-bold">📌 Remarque Chrome / PWA :</p>
                <p className="text-gray-300 leading-snug">
                  Chrome bloque l'installation PWA dans les cadres intégrés. Pour installer l'application sur Chrome, ouvrez-la directement dans un nouvel onglet.
                </p>
                <button
                  onClick={() => window.open(window.location.href, '_blank')}
                  className="w-full py-2 px-3 rounded-lg bg-[#D4AF37] text-black font-extrabold text-xs flex items-center justify-center gap-1.5 shadow"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Ouvrir dans un nouvel onglet pour installer</span>
                </button>
              </div>
            )}

            <div className="flex gap-2">
              {deferredPrompt && onInstallPwa && (
                <button
                  onClick={onInstallPwa}
                  className="flex-1 py-2.5 px-3 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#F5D061] text-black font-extrabold text-xs flex items-center justify-center gap-1.5 shadow-md hover:brightness-110"
                >
                  <Download className="w-4 h-4" />
                  <span>Installer PWA</span>
                </button>
              )}

              <button
                onClick={handleClearCache}
                className="flex-1 py-2.5 px-3 rounded-xl bg-gray-800 light:bg-gray-200 text-gray-200 light:text-gray-800 hover:bg-gray-700 font-bold text-xs flex items-center justify-center gap-1.5"
              >
                <RefreshCw className="w-3.5 h-3.5 text-[#D4AF37]" />
                <span>{cacheCleared ? 'Cache Vidé !' : 'Vider le cache'}</span>
              </button>
            </div>

            {/* Manual Chrome instructions in modal */}
            <div className="p-2.5 rounded-xl bg-black/40 light:bg-gray-100 border border-gray-800/80 text-[10px] font-mono text-gray-300 light:text-gray-700 space-y-1">
              <span className="font-bold text-[#D4AF37] block">Procédure manuelle Chrome :</span>
              <p>1. Ouvrez le site dans Chrome (hors cadre).</p>
              <p>2. Cliquez sur les <strong>⋮ 3 points</strong> &gt; <strong>"Installer AfriSOS"</strong>.</p>
            </div>

            <button
              onClick={() => {
                window.location.href = '/pwa-diagnostic';
              }}
              className="w-full py-2.5 px-3 rounded-xl bg-gray-900 border border-gray-700 text-[#D4AF37] font-mono font-bold text-xs flex items-center justify-center gap-1.5 hover:bg-black transition-all shadow"
            >
              <Terminal className="w-4 h-4 text-[#D4AF37]" />
              <span>Ouvrir l'Outil de Diagnostic PWA (/pwa-diagnostic)</span>
            </button>
          </div>

        </div>

        {/* Footer */}
        <div className="p-3 bg-[#121212] light:bg-gray-100 border-t border-gray-800 light:border-gray-200 flex items-center justify-between text-[11px] text-gray-400 shrink-0">
          <span>AfriSOS App • Build 2026</span>
          <button
            onClick={onClose}
            className="px-4 py-1.5 rounded-xl bg-[#D4AF37] text-black font-bold text-xs"
          >
            Fermer
          </button>
        </div>

      </div>
    </div>
  );
};
