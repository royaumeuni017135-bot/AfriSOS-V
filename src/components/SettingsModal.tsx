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
  Terminal,
  Lock,
  Shield
} from 'lucide-react';

import { ThemeMode } from '../utils/storage';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  theme: ThemeMode;
  onSelectTheme: (mode: ThemeMode) => void;
  textSize: 'compact' | 'standard' | 'grand';
  onSelectTextSize: (size: 'compact' | 'standard' | 'grand') => void;
  fontFamily: 'inter' | 'roboto' | 'jakarta' | 'system';
  onSelectFontFamily: (font: 'inter' | 'roboto' | 'jakarta' | 'system') => void;
  onOpenFounderDashboard?: () => void;
  deferredPrompt?: any;
  onInstallPwa?: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  onClose,
  theme,
  onSelectTheme,
  textSize,
  onSelectTextSize,
  fontFamily,
  onSelectFontFamily,
  onOpenFounderDashboard,
  deferredPrompt,
  onInstallPwa
}) => {
  const [copiedDomain, setCopiedDomain] = useState<string | null>(null);
  const [soundAlerts, setSoundAlerts] = useState(true);
  const [hapticFeedback, setHapticFeedback] = useState(true);
  const [assistanceNotifs, setAssistanceNotifs] = useState(true);
  const [emergencyAlerts, setEmergencyAlerts] = useState(true);
  const [cacheCleared, setCacheCleared] = useState(false);

  if (!isOpen) return null;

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
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/85 backdrop-blur-md animate-in fade-in duration-200">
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
                Paramètres AfriSOS
              </h2>
              <p className="text-xs text-gray-400 light:text-[#57524D]">
                Configuration, sécurité & personnalisation
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 rounded-full bg-gray-800/80 light:bg-[#EFECE3] text-gray-400 light:text-[#171513] hover:text-white light:hover:text-black transition-colors min-h-[44px] min-w-[44px] flex items-center justify-center"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">

          {/* 1. APPARENCE ET TEXTE */}
          <div className="p-4 rounded-2xl bg-[#0E0E0E] light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5E0D5] space-y-4">
            <div className="flex items-center justify-between border-b border-gray-800/60 light:border-[#E5E0D5]/60 pb-2">
              <span className="text-xs font-black uppercase tracking-wider text-[#D4AF37] light:text-[#A98720] flex items-center gap-1.5">
                <Sliders className="w-4 h-4" />
                <span>Apparence & Design</span>
              </span>
            </div>

            {/* Thèmes */}
            <div className="space-y-3">
              <label className="text-xs font-black text-white light:text-[#171513] block">Thème de l'application</label>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <button
                  onClick={() => onSelectTheme('light')}
                  disabled={theme === 'system'}
                  className={`p-3 rounded-xl border text-left transition-all flex flex-col justify-between gap-1 min-h-[90px] ${
                    theme === 'light' || (theme === 'system' && window.matchMedia && !window.matchMedia('(prefers-color-scheme: dark)').matches)
                      ? 'bg-white border-[#D4AF37] text-[#171513] shadow-sm'
                      : 'bg-black/25 light:bg-[#F7F4EC] border-gray-800 light:border-[#E5E0D5] text-gray-400 light:text-[#57524D] hover:border-[#D4AF37]/50'
                  } ${theme === 'system' ? 'opacity-65' : ''}`}
                >
                  <div className="flex items-center justify-between w-full">
                    <span className="text-xs font-black">Ivoire / Blanc / Or</span>
                    <Sun className="w-3.5 h-3.5 text-[#D4AF37]" />
                  </div>
                  <p className="text-[10px] text-gray-400 light:text-[#57524D] leading-snug">
                    Thème officiel principal d'AfriSOS, lisible et contrasté.
                  </p>
                </button>

                <button
                  onClick={() => onSelectTheme('dark')}
                  disabled={theme === 'system'}
                  className={`p-3 rounded-xl border text-left transition-all flex flex-col justify-between gap-1 min-h-[90px] ${
                    theme === 'dark' || (theme === 'system' && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches)
                      ? 'bg-[#151515] border-[#D4AF37] text-white shadow-sm'
                      : 'bg-black/25 light:bg-[#F7F4EC] border-gray-800 light:border-[#E5E0D5] text-gray-400 light:text-[#57524D] hover:border-[#D4AF37]/50'
                  } ${theme === 'system' ? 'opacity-65' : ''}`}
                >
                  <div className="flex items-center justify-between w-full">
                    <span className="text-xs font-black">Noir / Or</span>
                    <Moon className="w-3.5 h-3.5 text-[#D4AF37]" />
                  </div>
                  <p className="text-[10px] text-gray-400 light:text-[#57524D] leading-snug">
                    Thème secondaire sombre, noir profond et or officiel.
                  </p>
                </button>
              </div>

              {/* Automatic System Sync Option */}
              <div className="flex items-center justify-between p-3 rounded-xl bg-black/30 light:bg-[#F7F4EC] border border-gray-800/60 light:border-[#E5E0D5]/60 mt-1">
                <div className="space-y-0.5 max-w-[75%]">
                  <span className="text-xs font-bold text-white light:text-[#171513] block">Suivre le thème du système</span>
                  <p className="text-[10px] text-gray-400 light:text-[#57524D] leading-tight">
                    Active automatiquement Noir ou Ivoire selon votre téléphone.
                  </p>
                </div>
                <button
                  onClick={() => {
                    if (theme === 'system') {
                      const isSystemDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
                      onSelectTheme(isSystemDark ? 'dark' : 'light');
                    } else {
                      onSelectTheme('system');
                    }
                  }}
                  className={`relative inline-flex h-5 w-10 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                    theme === 'system' ? 'bg-[#D4AF37]' : 'bg-gray-700 light:bg-[#E5E0D5]'
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                      theme === 'system' ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
            </div>

            {/* Sizing */}
            <div className="space-y-2 pt-2 border-t border-gray-800/50 light:border-[#E5E0D5]/50">
              <div className="flex justify-between items-center">
                <label className="text-xs font-black text-white light:text-[#171513] block">Taille du texte</label>
                <span className="text-xs font-mono text-[#D4AF37] light:text-[#A98720] font-bold">
                  {textSize === 'compact' ? 'Compact (85%)' : textSize === 'standard' ? 'Standard (100%)' : 'Grand (115%)'}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {[
                  { id: 'compact', label: 'Compact' },
                  { id: 'standard', label: 'Standard' },
                  { id: 'grand', label: 'Grand' }
                ].map((opt) => (
                  <button
                    key={opt.id}
                    onClick={() => onSelectTextSize(opt.id as any)}
                    className={`py-2.5 px-1 rounded-lg border text-xs font-bold transition-all text-center min-h-[44px] flex items-center justify-center ${
                      textSize === opt.id
                        ? 'bg-[#D4AF37] text-black border-[#D4AF37] shadow-sm'
                        : 'bg-black/25 light:bg-[#F7F4EC] border-gray-800 light:border-[#E5E0D5] text-gray-300 light:text-[#171513] hover:border-[#D4AF37]/40'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Police */}
            <div className="space-y-2 pt-2 border-t border-gray-800/50 light:border-[#E5E0D5]/50">
              <div className="flex justify-between items-center">
                <label className="text-xs font-black text-white light:text-[#171513] block">Police de l'interface</label>
                <span className="text-xs font-mono text-[#D4AF37] light:text-[#A98720] font-bold">
                  {fontFamily === 'system' ? 'System UI' : fontFamily === 'jakarta' ? 'Plus Jakarta Sans' : fontFamily.charAt(0).toUpperCase() + fontFamily.slice(1)}
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                {[
                  { id: 'inter', label: 'Inter' },
                  { id: 'roboto', label: 'Roboto' },
                  { id: 'jakarta', label: 'Plus Jakarta Sans' },
                  { id: 'system', label: 'System UI' }
                ].map((opt) => (
                  <button
                    key={opt.id}
                    onClick={() => onSelectFontFamily(opt.id as any)}
                    className={`py-2 px-0.5 rounded-lg border text-xs font-bold transition-all text-center min-h-[44px] flex items-center justify-center ${
                      fontFamily === opt.id
                        ? 'bg-[#D4AF37] text-black border-[#D4AF37] shadow-sm'
                        : 'bg-black/25 light:bg-[#F7F4EC] border-gray-800 light:border-[#E5E0D5] text-gray-300 light:text-[#171513] hover:border-[#D4AF37]/40'
                    }`}
                    style={{
                      fontFamily: opt.id === 'system' ? 'system-ui' : opt.id === 'jakarta' ? 'Plus Jakarta Sans' : opt.label
                    }}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {/* Preview block in modal */}
              <div className="p-3 rounded-xl bg-black/40 light:bg-[#FAF7F0] border border-gray-800/80 light:border-[#E5E0D5] text-xs text-gray-300 light:text-[#171513] space-y-2">
                <p 
                  className="leading-relaxed"
                  style={{
                    fontFamily: fontFamily === 'system' ? 'system-ui' : fontFamily === 'jakarta' ? 'Plus Jakarta Sans' : fontFamily
                  }}
                >
                  <strong>Aperçu :</strong> AfriSOS utilise des technologies résilientes pour garantir la sécurité et l'entraide communautaire.
                </p>
              </div>
            </div>
          </div>

          {/* 2. Firebase & Authorised Domains Guide */}
          <div className="p-4 rounded-2xl bg-[#0E0E0E] light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5E0D5] space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-xs font-bold uppercase text-[#D4AF37]">
                <ShieldCheck className="w-4 h-4" />
                <span>Sécurité & Authentification</span>
              </div>
              <span className="text-[9px] font-mono font-bold bg-emerald-500/20 text-emerald-400 px-2 py-0.5 rounded-full border border-emerald-500/30">
                SSL / HTTPS
              </span>
            </div>

            <p className="text-xs text-gray-300 light:text-gray-700 leading-relaxed">
              Pour activer la connexion Google dans votre console Firebase, assurez-vous d'ajouter ce domaine aux domaines autorisés :
            </p>

            <div className="space-y-2">
              <div className="p-2.5 rounded-xl bg-black/60 light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5E0D5] flex items-center justify-between gap-2">
                <div className="truncate">
                  <span className="text-[10px] text-gray-400 block font-mono">Domaine actuel :</span>
                  <span className="text-xs font-mono font-bold text-[#D4AF37] truncate block">{currentHostname}</span>
                </div>
                <button
                  onClick={() => handleCopyDomain(currentHostname)}
                  className="px-3 py-1.5 rounded-lg bg-[#D4AF37] text-black font-extrabold text-[11px] shrink-0 hover:bg-[#F3C649] flex items-center gap-1 min-h-[44px]"
                >
                  {copiedDomain === currentHostname ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedDomain === currentHostname ? 'Copié !' : 'Copier'}</span>
                </button>
              </div>
            </div>
          </div>

          {/* 3. Super Founder Quick Access */}
          {onOpenFounderDashboard && (
            <div className="p-4 rounded-2xl bg-gradient-to-r from-[#1F190B] to-[#0E0E0E] border border-[#D4AF37] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-[#D4AF37]/20 text-[#D4AF37]">
                  <Crown className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="text-xs font-bold text-white">Espace Fondateur</h4>
                  <p className="text-[10px] text-[#D4AF37] font-mono font-bold">THE THRONE</p>
                </div>
              </div>

              <button
                onClick={() => {
                  onClose();
                  onOpenFounderDashboard();
                }}
                className="px-4 py-2 rounded-xl bg-[#D4AF37] text-black font-extrabold text-xs hover:bg-[#F3C649] transition-all shadow-md shrink-0 min-h-[44px]"
              >
                Accéder
              </button>
            </div>
          )}

          {/* 4. Notifications & Audio Preferences */}
          <div className="p-4 rounded-2xl bg-[#0E0E0E] light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5E0D5] space-y-3">
            <span className="text-xs font-bold uppercase tracking-wider text-[#D4AF37] flex items-center gap-1.5">
              <Bell className="w-4 h-4" />
              <span>Notifications & Vibrations</span>
            </span>

            <div className="space-y-2">
              <div className="flex items-center justify-between p-3 rounded-xl bg-black/40 light:bg-[#FAF7F0] border border-gray-800/40 light:border-[#E5E0D5]/40 text-xs">
                <span>Alertes sonores d'urgence SOS</span>
                <button
                  onClick={() => setSoundAlerts(!soundAlerts)}
                  className={`relative inline-flex h-5 w-10 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                    soundAlerts ? 'bg-[#D4AF37]' : 'bg-gray-700 light:bg-[#E5E0D5]'
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                      soundAlerts ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              <div className="flex items-center justify-between p-3 rounded-xl bg-black/40 light:bg-[#FAF7F0] border border-gray-800/40 light:border-[#E5E0D5]/40 text-xs">
                <span>Rétroaction haptique (Vibrations)</span>
                <button
                  onClick={() => setHapticFeedback(!hapticFeedback)}
                  className={`relative inline-flex h-5 w-10 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                    hapticFeedback ? 'bg-[#D4AF37]' : 'bg-gray-700 light:bg-[#E5E0D5]'
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                      hapticFeedback ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
            </div>
          </div>

          {/* 5. PWA & Cache Management */}
          <div className="p-4 rounded-2xl bg-[#0E0E0E] light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5E0D5] space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-[#D4AF37] flex items-center gap-1.5">
                <Smartphone className="w-4 h-4" />
                <span>Application & Stockage</span>
              </span>
              <span className="text-[9px] font-mono font-bold bg-emerald-500/20 text-emerald-400 px-2 py-0.5 rounded-full border border-emerald-500/30">
                SW En ligne
              </span>
            </div>

            <div className="flex gap-2">
              {deferredPrompt && onInstallPwa && (
                <button
                  onClick={onInstallPwa}
                  className="flex-1 py-2.5 px-3 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#F5D061] text-black font-extrabold text-xs flex items-center justify-center gap-1.5 shadow-md hover:brightness-110 min-h-[44px]"
                >
                  <Download className="w-4 h-4" />
                  <span>Installer PWA</span>
                </button>
              )}

              <button
                onClick={handleClearCache}
                className="flex-1 py-2.5 px-3 rounded-xl bg-gray-800 light:bg-[#FAF7F0] border border-gray-700 light:border-[#E5E0D5] text-gray-200 light:text-gray-800 hover:bg-gray-700 font-bold text-xs flex items-center justify-center gap-1.5 min-h-[44px]"
              >
                <RefreshCw className="w-3.5 h-3.5 text-[#D4AF37]" />
                <span>{cacheCleared ? 'Vidé !' : 'Vider le cache'}</span>
              </button>
            </div>

            <button
              onClick={() => {
                onClose();
                window.location.href = '/pwa-diagnostic';
              }}
              className="w-full py-2.5 px-3 rounded-xl bg-[#0E0E0E] border border-gray-700 text-[#D4AF37] font-mono font-bold text-xs flex items-center justify-center gap-1.5 hover:bg-black transition-all shadow min-h-[44px]"
            >
              <Terminal className="w-4 h-4 text-[#D4AF37]" />
              <span>Outils de Diagnostic PWA</span>
            </button>
          </div>

        </div>

        {/* Footer */}
        <div className="p-4 bg-[#101010] light:bg-gray-100 border-t border-gray-800 light:border-gray-200 flex items-center justify-between text-xs text-gray-400 shrink-0">
          <span>AfriSOS App • Build v1.0.4</span>
          <button
            onClick={onClose}
            className="px-5 py-2.5 rounded-xl bg-[#D4AF37] text-black font-black text-xs min-h-[44px]"
          >
            Fermer
          </button>
        </div>

      </div>
    </div>
  );
};
