import React, { useState } from 'react';
import { 
  ArrowLeft, 
  Settings, 
  User, 
  ShieldCheck, 
  Sliders, 
  Sun, 
  Moon, 
  Bell, 
  Key, 
  Smartphone, 
  RefreshCw, 
  LogOut, 
  Crown, 
  Copy, 
  Check, 
  Terminal, 
  ExternalLink, 
  Download, 
  Lock,
  Globe,
  MapPin,
  CheckCircle2,
  Shield,
  FileText
} from 'lucide-react';
import { SentinelleUser, CityPreset } from '../../types';
import { ThemeMode } from '../../utils/storage';
import { useAuth } from '../../context/AuthContext';

interface SettingsViewProps {
  onBack: () => void;
  user: SentinelleUser;
  selectedCity: CityPreset;
  theme: ThemeMode;
  onSelectTheme: (mode: ThemeMode) => void;
  textSize: 'compact' | 'standard' | 'grand';
  onSelectTextSize: (size: 'compact' | 'standard' | 'grand') => void;
  fontFamily: 'inter' | 'roboto' | 'jakarta' | 'system';
  onSelectFontFamily: (font: 'inter' | 'roboto' | 'jakarta' | 'system') => void;
  onOpenFounderDashboard?: () => void;
  deferredPrompt?: any;
  onInstallPwa?: () => void;
  isSuperFounder?: boolean;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  onBack,
  user,
  selectedCity,
  theme,
  onSelectTheme,
  textSize,
  onSelectTextSize,
  fontFamily,
  onSelectFontFamily,
  onOpenFounderDashboard,
  deferredPrompt,
  onInstallPwa,
  isSuperFounder
}) => {
  const { signOutUser, isGuest, signInWithGoogle, updateUserProfile } = useAuth();

  const [soundAlerts, setSoundAlerts] = useState(true);
  const [hapticFeedback, setHapticFeedback] = useState(true);
  const [assistanceNotifs, setAssistanceNotifs] = useState(true);
  const [emergencyAlerts, setEmergencyAlerts] = useState(true);

  const [copiedDomain, setCopiedDomain] = useState<string | null>(null);
  const [cacheCleared, setCacheCleared] = useState(false);
  const [isSignOutConfirming, setIsSignOutConfirming] = useState(false);

  // Edit profile state
  const [isEditingProfile, setIsEditingProfile] = useState(false);
  const [editName, setEditName] = useState(user.name);
  const [editBio, setEditBio] = useState(user.bio || '');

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

  const handleSaveProfile = async () => {
    if (!editName.trim()) return;
    await updateUserProfile({
      name: editName.trim(),
      bio: editBio.trim()
    });
    setIsEditingProfile(false);
  };

  const handleSignOut = async () => {
    await signOutUser();
    onBack();
  };

  return (
    <div className="w-full max-w-2xl mx-auto pb-28 space-y-6 animate-in fade-in duration-200 px-3 sm:px-0">
      
      {/* 1. Header with Back Button */}
      <div className="flex items-center justify-between pb-4 border-b border-gray-800/80 light:border-[#E5E0D5]">
        <div className="flex items-center gap-3">
          <button
            onClick={onBack}
            className="p-2 rounded-xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] text-gray-300 light:text-[#171513] hover:text-[#D4AF37] transition-all active:scale-95 flex items-center justify-center min-h-[44px] min-w-[44px]"
            title="Retour"
            aria-label="Retour"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <h1 className="text-xl font-black font-serif tracking-wider text-white light:text-[#171513] flex items-center gap-2">
              <Settings className="w-5 h-5 text-[#D4AF37]" />
              <span>Paramètres</span>
            </h1>
            <p className="text-sm text-gray-400 light:text-[#57524D]">
              Personnalisation, sécurité et gestion du compte
            </p>
          </div>
        </div>

        <span className="text-xs font-mono px-2.5 py-1 rounded-full bg-[#D4AF37]/15 text-[#D4AF37] light:text-[#A98720] border border-[#D4AF37]/30 font-bold">
          v1.0.4 - PROD
        </span>
      </div>

      {/* 2. COMPTE SECTION */}
      <div className="p-5 rounded-3xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] shadow-sm space-y-4">
        <div className="flex items-center justify-between">
          <span className="text-xs font-black uppercase tracking-widest text-[#D4AF37] light:text-[#A98720] flex items-center gap-2 font-mono">
            <User className="w-4 h-4" />
            <span>Mon Compte</span>
          </span>

          <span className={`text-xs font-mono font-bold px-2.5 py-0.5 rounded-full border ${
            isGuest 
              ? 'bg-amber-500/10 text-amber-400 border-amber-500/30' 
              : 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
          }`}>
            {isGuest ? '● Mode Invité' : '✓ Compte Connecté'}
          </span>
        </div>

        {/* User Card */}
        <div className="p-4 rounded-2xl bg-[#0E0E0E] light:bg-[#F7F4EC] border border-gray-800/80 light:border-[#E5E0D5] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <img 
              src={user.avatar} 
              alt={user.name} 
              className="w-14 h-14 rounded-full object-cover border-2 border-[#D4AF37] shrink-0"
              referrerPolicy="no-referrer"
            />
            <div>
              <div className="flex items-center gap-1.5">
                <h3 className="text-base font-black text-white light:text-[#171513]">
                  {user.name}
                </h3>
                {user.role === 'SENTINEL' && (
                  <ShieldCheck className="w-4 h-4 text-[#D4AF37]" title="Sentinelle Certifiée" />
                )}
              </div>

              <p className="text-xs text-gray-400 light:text-[#57524D] flex items-center gap-1 mt-0.5">
                <MapPin className="w-3.5 h-3.5 text-[#D4AF37]" />
                <span>{selectedCity.name} • {user.district || 'Territoire central'}</span>
              </p>

              {user.email && (
                <p className="text-xs font-mono text-gray-500 light:text-[#57524D] truncate max-w-[200px] sm:max-w-xs mt-0.5">
                  {user.email}
                </p>
              )}
            </div>
          </div>

          <div className="flex gap-2">
            {!isGuest ? (
              <button
                onClick={() => setIsEditingProfile(!isEditingProfile)}
                className="px-4 py-2 rounded-xl bg-white/5 light:bg-[#FFFFFF] border border-white/10 light:border-[#E5E0D5] text-xs font-black text-[#D4AF37] hover:bg-[#D4AF37] hover:text-black transition-all shrink-0 min-h-[44px]"
              >
                {isEditingProfile ? 'Annuler' : 'Éditer le profil'}
              </button>
            ) : (
              <button
                onClick={signInWithGoogle}
                className="px-4 py-2 rounded-xl bg-[#D4AF37] text-black text-xs font-black hover:bg-[#F3C649] transition-all shrink-0 min-h-[44px]"
              >
                S'authentifier
              </button>
            )}
          </div>
        </div>

        {/* Edit Profile Form */}
        {isEditingProfile && (
          <div className="p-4 rounded-2xl bg-[#151515] light:bg-[#FAF7F0] border border-[#D4AF37]/40 space-y-3 animate-in fade-in duration-150">
            <h4 className="text-xs font-black text-white light:text-[#171513] uppercase tracking-wider">Modifier mes informations publiques</h4>
            
            <div className="space-y-3">
              <div>
                <label className="text-xs font-mono text-gray-400 light:text-[#57524D] block mb-1">Nom ou Pseudo public</label>
                <input 
                  type="text" 
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] text-sm text-white light:text-[#171513] focus:border-[#D4AF37] outline-none"
                />
              </div>

              <div>
                <label className="text-xs font-mono text-gray-400 light:text-[#57524D] block mb-1">Présentation / Biographie</label>
                <textarea 
                  value={editBio}
                  onChange={(e) => setEditBio(e.target.value)}
                  rows={2}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] text-sm text-white light:text-[#171513] focus:border-[#D4AF37] outline-none resize-none"
                />
              </div>
            </div>

            <button
              onClick={handleSaveProfile}
              className="w-full py-3 rounded-xl bg-[#D4AF37] text-black font-extrabold text-xs hover:bg-[#F3C649] transition-colors min-h-[44px]"
            >
              Enregistrer les modifications
            </button>
          </div>
        )}

        {/* Guest Warning Banner if in Guest mode */}
        {isGuest && (
          <div className="p-4 rounded-2xl bg-[#1A140B] light:bg-[#FFF9EA] border border-[#D4AF37]/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-0.5">
              <span className="text-xs font-black text-[#D4AF37] block">Connexion Recommandée</span>
              <p className="text-xs text-gray-300 light:text-[#57524D] leading-snug">
                Connectez-vous pour synchroniser vos rapports de sentinelle et conserver votre réputation civique.
              </p>
            </div>
            <button
              onClick={signInWithGoogle}
              className="px-4 py-2 rounded-xl bg-[#D4AF37] hover:bg-[#E6C65A] text-black font-black text-xs transition-colors whitespace-nowrap min-h-[44px]"
            >
              Se connecter avec Google
            </button>
          </div>
        )}
      </div>

      {/* 3. APPARENCE SECTION */}
      <div className="p-5 rounded-3xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] shadow-sm space-y-4">
        <div className="flex items-center justify-between">
          <span className="text-xs font-black uppercase tracking-widest text-[#D4AF37] light:text-[#A98720] flex items-center gap-2 font-mono">
            <Sliders className="w-4 h-4" />
            <span>Apparence & Design</span>
          </span>
        </div>

        {/* Theme Preference */}
        <div className="space-y-3">
          <label className="text-sm font-black text-white light:text-[#171513] block">Thème de l'application</label>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <button
              onClick={() => onSelectTheme('dark')}
              disabled={theme === 'system'}
              className={`p-4 rounded-2xl border text-left transition-all flex flex-col justify-between gap-1 min-h-[110px] ${
                theme === 'dark' || (theme === 'system' && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches)
                  ? 'bg-[#151515] border-[#D4AF37] text-white shadow-md'
                  : 'bg-[#101010] light:bg-[#FAF7F0] border-gray-800 light:border-[#E5E0D5] text-gray-400 light:text-[#57524D] hover:border-[#D4AF37]/50'
              } ${theme === 'system' ? 'opacity-65' : ''} min-h-[44px]`}
            >
              <div className="flex items-center justify-between w-full">
                <span className="text-sm font-black">Noir Premium</span>
                <Moon className="w-4 h-4 text-[#D4AF37]" />
              </div>
              <p className="text-xs text-gray-400 light:text-[#57524D] mt-1 leading-snug">
                Thème officiel AfriSOS sombre, noir profond et accents or.
              </p>
            </button>

            <button
              onClick={() => onSelectTheme('light')}
              disabled={theme === 'system'}
              className={`p-4 rounded-2xl border text-left transition-all flex flex-col justify-between gap-1 min-h-[110px] ${
                theme === 'light' || (theme === 'system' && window.matchMedia && !window.matchMedia('(prefers-color-scheme: dark)').matches)
                  ? 'bg-white border-[#D4AF37] text-[#171513] shadow-md'
                  : 'bg-[#101010] light:bg-[#FAF7F0] border-gray-800 light:border-[#E5E0D5] text-gray-400 light:text-[#57524D] hover:border-[#D4AF37]/50'
              } ${theme === 'system' ? 'opacity-65' : ''} min-h-[44px]`}
            >
              <div className="flex items-center justify-between w-full">
                <span className="text-sm font-black">Ivoire Premium</span>
                <Sun className="w-4 h-4 text-[#D4AF37]" />
              </div>
              <p className="text-xs text-gray-400 light:text-[#57524D] mt-1 leading-snug">
                Thème officiel AfriSOS clair, blanc cassé et accents or.
              </p>
            </button>
          </div>

          {/* Automatic System Sync Option */}
          <div className="flex items-center justify-between p-4 rounded-2xl bg-[#0E0E0E] light:bg-[#F7F4EC] border border-gray-800/80 light:border-[#E5E0D5] mt-1">
            <div className="space-y-0.5 max-w-[75%]">
              <span className="text-xs sm:text-sm font-black text-white light:text-[#171513] block">Suivre le thème du système</span>
              <p className="text-xs text-gray-400 light:text-[#57524D] leading-snug">
                Bascule automatiquement de Noir à Ivoire selon les préférences globales de votre téléphone.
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
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                theme === 'system' ? 'bg-[#D4AF37]' : 'bg-gray-700 light:bg-[#E5E0D5]'
              }`}
            >
              <span
                className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                  theme === 'system' ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>
        </div>

        {/* Text Size Preference */}
        <div className="space-y-3 pt-3 border-t border-gray-800/60 light:border-[#E5E0D5]/60">
          <div className="flex justify-between items-center">
            <label className="text-sm font-black text-white light:text-[#171513] block">Taille de police globale</label>
            <span className="text-xs font-bold text-[#D4AF37] light:text-[#A98720] font-mono">
              {textSize === 'compact' ? 'Compact (85%)' : textSize === 'standard' ? 'Standard (100%)' : 'Grand (115%)'}
            </span>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {[
              { id: 'compact', label: 'Compact' },
              { id: 'standard', label: 'Standard' },
              { id: 'grand', label: 'Grand' }
            ].map((opt) => (
              <button
                key={opt.id}
                onClick={() => onSelectTextSize(opt.id as any)}
                className={`py-3 px-2 rounded-xl border text-xs font-black transition-all text-center min-h-[44px] flex items-center justify-center ${
                  textSize === opt.id
                    ? 'bg-[#D4AF37] text-black border-[#D4AF37] shadow-sm'
                    : 'bg-[#101010] light:bg-[#F7F4EC] border-gray-800 light:border-[#E5E0D5] text-gray-300 light:text-[#171513] hover:border-[#D4AF37]/40'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Font Family Preference */}
        <div className="space-y-3 pt-3 border-t border-gray-800/60 light:border-[#E5E0D5]/60">
          <div className="flex justify-between items-center">
            <label className="text-sm font-black text-white light:text-[#171513] block">Police de l'interface</label>
            <span className="text-xs font-bold text-[#D4AF37] light:text-[#A98720] font-mono">
              {fontFamily === 'system' ? 'System UI' : fontFamily === 'jakarta' ? 'Plus Jakarta Sans' : fontFamily.charAt(0).toUpperCase() + fontFamily.slice(1)}
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {[
              { id: 'inter', label: 'Inter' },
              { id: 'roboto', label: 'Roboto' },
              { id: 'jakarta', label: 'Plus Jakarta Sans' },
              { id: 'system', label: 'System UI' }
            ].map((opt) => (
              <button
                key={opt.id}
                onClick={() => onSelectFontFamily(opt.id as any)}
                className={`py-3 px-1 rounded-xl border text-xs font-black transition-all text-center min-h-[44px] flex items-center justify-center ${
                  fontFamily === opt.id
                    ? 'bg-[#D4AF37] text-black border-[#D4AF37] shadow-sm'
                    : 'bg-[#101010] light:bg-[#F7F4EC] border-gray-800 light:border-[#E5E0D5] text-gray-300 light:text-[#171513] hover:border-[#D4AF37]/40'
                }`}
                style={{
                  fontFamily: opt.id === 'system' ? 'system-ui' : opt.id === 'jakarta' ? 'Plus Jakarta Sans' : opt.label
                }}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* 4. AFFICHAGE PREVIEW SECTION */}
      <div className="p-5 rounded-3xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] shadow-sm space-y-3">
        <span className="text-xs font-black uppercase tracking-widest text-[#D4AF37] light:text-[#A98720] flex items-center gap-2 font-mono">
          <Smartphone className="w-4 h-4" />
          <span>Prévisualisation de l'Apparence</span>
        </span>
        
        <div className="p-4 rounded-2xl bg-[#0E0E0E] light:bg-[#F7F4EC] border border-gray-800/80 light:border-[#E5E0D5] mt-2 space-y-3">
          <div className="flex items-center justify-between border-b border-gray-800/40 light:border-[#E5E0D5]/40 pb-2">
            <span className="text-xs font-mono text-gray-500 light:text-[#57524D] uppercase tracking-wider block">Aperçu interactif :</span>
            <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
          </div>

          <div className="space-y-2">
            <h3 
              className="text-base font-black text-white light:text-[#171513] font-serif"
              style={{
                fontFamily: fontFamily === 'system' ? 'system-ui' : fontFamily === 'jakarta' ? 'Plus Jakarta Sans' : fontFamily
              }}
            >
              Coopération & Alerte
            </h3>
            
            <p 
              className="text-xs sm:text-sm text-gray-300 light:text-[#57524D] leading-relaxed"
              style={{
                fontFamily: fontFamily === 'system' ? 'system-ui' : fontFamily === 'jakarta' ? 'Plus Jakarta Sans' : fontFamily
              }}
            >
              L'application citoyenne AfriSOS utilise des technologies résilientes pour garantir la sécurité et l'entraide communautaire. Chaque signalement partagé aide à sauver des vies.
            </p>

            <div className="pt-2">
              <button 
                disabled
                className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#F5D061] text-black font-extrabold text-xs transition-transform flex items-center justify-center gap-2 shadow"
                style={{
                  fontFamily: fontFamily === 'system' ? 'system-ui' : fontFamily === 'jakarta' ? 'Plus Jakarta Sans' : fontFamily
                }}
              >
                <Bell className="w-4 h-4" />
                <span>SIGNALER UNE URGENCE CITOYENNE (SOS)</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* 5. NOTIFICATIONS & ALERTES SECTION */}
      <div className="p-5 rounded-3xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] shadow-sm space-y-4">
        <span className="text-xs font-black uppercase tracking-widest text-[#D4AF37] light:text-[#A98720] flex items-center gap-2 font-mono">
          <Bell className="w-4 h-4" />
          <span>Notifications & Alertes</span>
        </span>

        <div className="space-y-3">
          <div className="flex items-center justify-between p-4 rounded-2xl bg-[#0E0E0E] light:bg-[#F7F4EC] border border-gray-800/80 light:border-[#E5E0D5]">
            <div className="max-w-[80%] space-y-0.5">
              <span className="text-sm font-black text-white light:text-[#171513] block">Alertes sonores d'urgence SOS</span>
              <p className="text-xs text-gray-400 light:text-[#57524D] leading-tight">Activer les signaux d'avertissement sonore à haute priorité.</p>
            </div>
            <button
              onClick={() => setSoundAlerts(!soundAlerts)}
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                soundAlerts ? 'bg-[#D4AF37]' : 'bg-gray-700 light:bg-[#E5E0D5]'
              }`}
            >
              <span
                className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                  soundAlerts ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          <div className="flex items-center justify-between p-4 rounded-2xl bg-[#0E0E0E] light:bg-[#F7F4EC] border border-gray-800/80 light:border-[#E5E0D5]">
            <div className="max-w-[80%] space-y-0.5">
              <span className="text-sm font-black text-white light:text-[#171513] block">Vibrations haptiques tactiles</span>
              <p className="text-xs text-gray-400 light:text-[#57524D] leading-tight">Rétroaction physique immédiate lors de l'envoi d'une alerte.</p>
            </div>
            <button
              onClick={() => setHapticFeedback(!hapticFeedback)}
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                hapticFeedback ? 'bg-[#D4AF37]' : 'bg-gray-700 light:bg-[#E5E0D5]'
              }`}
            >
              <span
                className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                  hapticFeedback ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          <div className="flex items-center justify-between p-4 rounded-2xl bg-[#0E0E0E] light:bg-[#F7F4EC] border border-gray-800/80 light:border-[#E5E0D5]">
            <div className="max-w-[80%] space-y-0.5">
              <span className="text-sm font-black text-white light:text-[#171513] block">Réponses de l'assistance citoyenne</span>
              <p className="text-xs text-gray-400 light:text-[#57524D] leading-tight">Recevoir une notification lors d'une réponse de la cellule de crise.</p>
            </div>
            <button
              onClick={() => setAssistanceNotifs(!assistanceNotifs)}
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                assistanceNotifs ? 'bg-[#D4AF37]' : 'bg-gray-700 light:bg-[#E5E0D5]'
              }`}
            >
              <span
                className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                  assistanceNotifs ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          <div className="flex items-center justify-between p-4 rounded-2xl bg-[#0E0E0E] light:bg-[#F7F4EC] border border-gray-800/80 light:border-[#E5E0D5]">
            <div className="max-w-[80%] space-y-0.5">
              <span className="text-sm font-black text-white light:text-[#171513] block">Alertes de crise territoriales</span>
              <p className="text-xs text-gray-400 light:text-[#57524D] leading-tight">Diffusions géolocalisées d'urgence pour {selectedCity.name}.</p>
            </div>
            <button
              onClick={() => setEmergencyAlerts(!emergencyAlerts)}
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                emergencyAlerts ? 'bg-[#D4AF37]' : 'bg-gray-700 light:bg-[#E5E0D5]'
              }`}
            >
              <span
                className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                  emergencyAlerts ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>
        </div>
      </div>

      {/* 6. CONFIDENTIALITÉ & SÉCURITÉ SECTION */}
      <div className="p-5 rounded-3xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] shadow-sm space-y-4">
        <span className="text-xs font-black uppercase tracking-widest text-[#D4AF37] light:text-[#A98720] flex items-center gap-2 font-mono">
          <ShieldCheck className="w-4 h-4" />
          <span>Confidentialité & Sécurité</span>
        </span>

        <div className="space-y-3">
          {/* État de sécurité */}
          <div className="p-4 rounded-2xl bg-[#0E0E0E] light:bg-[#F7F4EC] border border-gray-800/80 light:border-[#E5E0D5] flex items-start gap-3">
            <Lock className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <span className="text-sm font-black text-white light:text-[#171513] block">Protection & Chiffrement SSL/TLS</span>
              <p className="text-xs text-gray-400 light:text-[#57524D] leading-relaxed">
                Toutes les communications vers la base de données et l'authentification Firebase utilisent un chiffrement fort. Vos données d'identification et sessions restent cryptées en transit.
              </p>
            </div>
          </div>

          {/* Protection des données */}
          <div className="p-4 rounded-2xl bg-[#0E0E0E] light:bg-[#F7F4EC] border border-gray-800/80 light:border-[#E5E0D5] flex items-start gap-3">
            <Shield className="w-5 h-5 text-[#D4AF37] shrink-0 mt-0.5" />
            <div className="space-y-1">
              <span className="text-sm font-black text-white light:text-[#171513] block">Protection des données personnelles</span>
              <p className="text-xs text-gray-400 light:text-[#57524D] leading-relaxed">
                Vos coordonnées et positions GPS ne sont jamais vendues ou distribuées. Votre historique de sentinelle n'est visible que par les cellules d'assistance vérifiées d'AfriSOS.
              </p>
            </div>
          </div>

          {/* Secure domain details */}
          <div className="p-4 rounded-2xl bg-[#0E0E0E] light:bg-[#F7F4EC] border border-gray-800/80 light:border-[#E5E0D5] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="truncate">
              <span className="text-xs text-gray-400 light:text-[#57524D] block font-mono">Hôte sécurisé vérifié :</span>
              <span className="text-sm font-mono font-black text-[#D4AF37] light:text-[#A98720] truncate block">{currentHostname}</span>
            </div>
            <button
              onClick={() => handleCopyDomain(currentHostname)}
              className="px-4 py-2 rounded-xl bg-[#D4AF37] text-black font-extrabold text-xs shrink-0 hover:bg-[#F3C649] flex items-center justify-center gap-1.5 min-h-[44px]"
            >
              {copiedDomain === currentHostname ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              <span>{copiedDomain === currentHostname ? 'Copié !' : 'Copier l\'hôte'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* 7. APPLICATION SECTION */}
      <div className="p-5 rounded-3xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] shadow-sm space-y-4">
        <span className="text-xs font-black uppercase tracking-widest text-[#D4AF37] light:text-[#A98720] flex items-center gap-2 font-mono">
          <Smartphone className="w-4 h-4" />
          <span>Application & Stockage</span>
        </span>

        <div className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {deferredPrompt && onInstallPwa && (
              <button
                onClick={onInstallPwa}
                className="py-3 px-4 rounded-2xl bg-[#D4AF37] text-black font-black text-xs flex items-center justify-center gap-2 shadow hover:bg-[#F3C649] transition-all min-h-[44px]"
              >
                <Download className="w-4 h-4" />
                <span>Installer AfriSOS PWA</span>
              </button>
            )}

            <button
              onClick={handleClearCache}
              className="py-3 px-4 rounded-2xl bg-gray-800/80 light:bg-[#F7F4EC] border border-gray-700 light:border-[#E5E0D5] text-gray-200 light:text-[#171513] hover:bg-gray-700 font-bold text-xs flex items-center justify-center gap-2 transition-colors min-h-[44px]"
            >
              <RefreshCw className="w-4 h-4 text-[#D4AF37]" />
              <span>{cacheCleared ? 'Mise à jour effectuée !' : 'Vider le cache local'}</span>
            </button>
          </div>

          <button
            onClick={() => {
              window.location.href = '/pwa-diagnostic';
            }}
            className="w-full py-3 px-4 rounded-2xl bg-[#0E0E0E] light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5E0D5] text-[#D4AF37] light:text-[#A98720] font-mono font-black text-xs flex items-center justify-center gap-2 hover:bg-black transition-all min-h-[44px]"
          >
            <Terminal className="w-4 h-4 text-[#D4AF37]" />
            <span>Outils de Diagnostic et Conformité PWA</span>
          </button>
        </div>
      </div>

      {/* 8. THE THRONE SECTION (Founder) */}
      {isSuperFounder && onOpenFounderDashboard && (
        <div className="p-5 rounded-3xl bg-gradient-to-r from-[#21170A] via-[#16130B] to-[#0D121B] border-2 border-[#D4AF37]/70 shadow-[0_0_20px_rgba(212,175,55,0.2)] flex flex-col sm:flex-row sm:items-center justify-between gap-4 relative overflow-hidden">
          <div className="flex items-center gap-3 relative z-10">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#D4AF37] to-[#997819] text-black font-black flex items-center justify-center shadow-lg shrink-0">
              <Crown className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <h4 className="text-sm font-black font-serif text-[#D4AF37] uppercase tracking-wide">THE THRONE</h4>
                <span className="text-[9px] font-mono font-extrabold px-1.5 py-0.5 rounded bg-[#D4AF37]/20 text-[#D4AF37] border border-[#D4AF37]/40 uppercase">
                  SOUVERAIN
                </span>
              </div>
              <p className="text-xs text-gray-300 font-mono">Panneau de contrôle global AfriSOS</p>
            </div>
          </div>

          <button
            onClick={onOpenFounderDashboard}
            className="px-5 py-3 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#F5D061] text-black font-black text-xs hover:scale-105 transition-all shadow-md shrink-0 flex items-center justify-center gap-2 min-h-[44px]"
          >
            <Crown className="w-4 h-4" />
            <span>Accéder au Trône</span>
          </button>
        </div>
      )}

      {/* 9. DECONNEXION */}
      <div className="pt-2">
        {!isSignOutConfirming ? (
          <button
            onClick={() => setIsSignOutConfirming(true)}
            className="w-full py-4 px-4 rounded-2xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 font-black text-xs border border-rose-500/30 flex items-center justify-center gap-2 transition-all active:scale-[0.99] min-h-[44px]"
          >
            <LogOut className="w-4 h-4" />
            <span>Se déconnecter de la session</span>
          </button>
        ) : (
          <div className="p-4 rounded-2xl bg-rose-950/40 border border-rose-500/50 space-y-3 text-center animate-in fade-in duration-150">
            <p className="text-xs font-black text-rose-200">
              Voulez-vous vraiment vous déconnecter ?
            </p>
            <p className="text-xs text-rose-300/80">
              Vous repasserez en mode Invité et vos données privées ne seront plus affichées sur cet appareil.
            </p>
            <div className="flex gap-2 pt-1">
              <button
                onClick={() => setIsSignOutConfirming(false)}
                className="flex-1 py-2.5 rounded-xl bg-gray-800 text-gray-300 font-bold text-xs hover:bg-gray-700 min-h-[44px]"
              >
                Annuler
              </button>
              <button
                onClick={handleSignOut}
                className="flex-1 py-2.5 rounded-xl bg-rose-600 text-white font-extrabold text-xs hover:bg-rose-500 shadow min-h-[44px]"
              >
                Déconnexion
              </button>
            </div>
          </div>
        )}
      </div>

    </div>
  );
};
