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
    <div className="w-full max-w-2xl mx-auto pb-24 space-y-5 animate-in fade-in duration-200">
      
      {/* 1. Header with Back Button */}
      <div className="flex items-center justify-between pb-3.5 border-b border-gray-800/80 light:border-[#E5E0D5]">
        <div className="flex items-center gap-3">
          <button
            onClick={onBack}
            className="p-2 rounded-xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] text-gray-300 light:text-[#171513] hover:text-[#D4AF37] transition-all active:scale-95"
            title="Retour"
            aria-label="Retour"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <h1 className="text-lg font-black font-serif tracking-wider text-white light:text-[#171513] flex items-center gap-2">
              <Settings className="w-5 h-5 text-[#D4AF37]" />
              <span>Paramètres</span>
            </h1>
            <p className="text-[11px] text-gray-400 light:text-[#6B6661]">
              Configuration globale, sécurité & compte
            </p>
          </div>
        </div>

        <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-[#D4AF37]/15 text-[#D4AF37] light:text-[#A98720] border border-[#D4AF37]/30 font-bold">
          AfriSOS v1.0
        </span>
      </div>

      {/* 2. SECTION 1: MON COMPTE */}
      <div className="p-4 rounded-3xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] shadow-sm space-y-4">
        <div className="flex items-center justify-between">
          <span className="text-xs font-black uppercase tracking-widest text-[#D4AF37] light:text-[#A98720] flex items-center gap-2 font-mono">
            <User className="w-4 h-4" />
            <span>MON COMPTE</span>
          </span>

          <span className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-full border ${
            isGuest 
              ? 'bg-amber-500/10 text-amber-400 border-amber-500/30' 
              : 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
          }`}>
            {isGuest ? '● Mode Invité' : '✓ Compte Connecté'}
          </span>
        </div>

        {/* User Card */}
        <div className="p-3.5 rounded-2xl bg-[#121212] light:bg-[#FAF7F0] border border-gray-800/80 light:border-[#E5E0D5] flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <img 
              src={user.avatar} 
              alt={user.name} 
              className="w-12 h-12 rounded-full object-cover border-2 border-[#D4AF37] shrink-0"
            />
            <div>
              <div className="flex items-center gap-1.5">
                <h3 className="text-sm font-bold text-white light:text-[#171513]">
                  {user.name}
                </h3>
                {user.role === 'SENTINEL' && (
                  <ShieldCheck className="w-4 h-4 text-[#D4AF37]" title="Sentinelle Certifiée" />
                )}
              </div>

              <p className="text-[11px] text-gray-400 light:text-[#6B6661] flex items-center gap-1 mt-0.5">
                <MapPin className="w-3 h-3 text-[#D4AF37]" />
                <span>{selectedCity.name} • {user.district || 'Territoire central'}</span>
              </p>

              {user.email && (
                <p className="text-[10px] font-mono text-gray-500 light:text-[#8C867E] truncate max-w-[200px] sm:max-w-xs mt-0.5">
                  {user.email}
                </p>
              )}
            </div>
          </div>

          {!isGuest && (
            <button
              onClick={() => setIsEditingProfile(!isEditingProfile)}
              className="px-3 py-1.5 rounded-xl bg-white/5 light:bg-[#EFECE3] border border-white/10 light:border-[#E5E0D5] text-xs font-bold text-[#D4AF37] hover:bg-[#D4AF37] hover:text-black transition-all shrink-0"
            >
              {isEditingProfile ? 'Annuler' : 'Éditer'}
            </button>
          )}
        </div>

        {/* Edit Profile Form */}
        {isEditingProfile && (
          <div className="p-3.5 rounded-2xl bg-[#151515] light:bg-[#F5F2EB] border border-[#D4AF37]/40 space-y-3 animate-in fade-in duration-150">
            <h4 className="text-xs font-bold text-white light:text-[#171513]">Modifier mes informations publiques</h4>
            
            <div className="space-y-2">
              <div>
                <label className="text-[10px] font-mono text-gray-400 block mb-1">Nom ou Pseudo</label>
                <input 
                  type="text" 
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] text-xs text-white light:text-[#171513] focus:border-[#D4AF37] outline-none"
                />
              </div>

              <div>
                <label className="text-[10px] font-mono text-gray-400 block mb-1">Présentation / Bio</label>
                <textarea 
                  value={editBio}
                  onChange={(e) => setEditBio(e.target.value)}
                  rows={2}
                  className="w-full px-3 py-2 rounded-xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] text-xs text-white light:text-[#171513] focus:border-[#D4AF37] outline-none resize-none"
                />
              </div>
            </div>

            <button
              onClick={handleSaveProfile}
              className="w-full py-2 rounded-xl bg-[#D4AF37] text-black font-extrabold text-xs hover:bg-[#F3C649] transition-colors"
            >
              Enregistrer les modifications
            </button>
          </div>
        )}

        {/* Guest Warning Banner if in Guest mode */}
        {isGuest && (
          <div className="p-3.5 rounded-2xl bg-[#1A140B] light:bg-[#FFF9EA] border border-[#D4AF37]/40 flex items-center justify-between gap-3">
            <div className="space-y-0.5">
              <span className="text-xs font-bold text-[#D4AF37] block">Connexion Google Recommandée</span>
              <p className="text-[11px] text-gray-300 light:text-[#6B6661] leading-snug">
                Connectez-vous pour sauvegarder votre niveau Sentinelle et votre Wallet sur tous vos appareils.
              </p>
            </div>
            <button
              onClick={signInWithGoogle}
              className="px-3.5 py-2 rounded-xl bg-[#D4AF37] text-black font-extrabold text-xs hover:bg-[#F3C649] transition-all shadow shrink-0"
            >
              Se connecter
            </button>
          </div>
        )}
      </div>

      {/* 3. SECTION 2: APPARENCE & THÈME */}
      <div className="p-4 rounded-3xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] shadow-sm space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-black uppercase tracking-widest text-[#D4AF37] light:text-[#A98720] flex items-center gap-2 font-mono">
            <Sliders className="w-4 h-4" />
            <span>APPARENCE ET DESIGN SYSTEM</span>
          </span>
          <span className="text-[10px] text-gray-400 light:text-[#6B6661] font-mono">
            {theme === 'dark' ? '● Noir Premium' : theme === 'light' ? '○ Ivoire Premium' : '⚙️ Système'}
          </span>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <button
            onClick={() => onSelectTheme('dark')}
            className={`p-3 rounded-2xl border flex flex-col items-center justify-center gap-1.5 transition-all text-center ${
              theme === 'dark' 
                ? 'bg-[#151515] border-[#D4AF37] text-white shadow-md font-bold' 
                : 'bg-[#101010] light:bg-[#FAF7F0] border-gray-800 light:border-[#E5E0D5] text-gray-400 light:text-[#6B6661] hover:text-white light:hover:text-[#171513]'
            }`}
          >
            <Moon className="w-4 h-4 text-[#D4AF37]" />
            <span className="text-xs font-bold">Noir Premium</span>
            <span className="text-[9px] text-gray-500 font-mono">#050505</span>
          </button>

          <button
            onClick={() => onSelectTheme('light')}
            className={`p-3 rounded-2xl border flex flex-col items-center justify-center gap-1.5 transition-all text-center ${
              theme === 'light' 
                ? 'bg-white border-[#D4AF37] text-[#171513] shadow-md font-bold' 
                : 'bg-[#101010] light:bg-[#FAF7F0] border-gray-800 light:border-[#E5E0D5] text-gray-400 light:text-[#6B6661] hover:text-white light:hover:text-[#171513]'
            }`}
          >
            <Sun className="w-4 h-4 text-[#D4AF37]" />
            <span className="text-xs font-bold">Ivoire Premium</span>
            <span className="text-[9px] text-gray-500 font-mono">Ivoire & Or</span>
          </button>

          <button
            onClick={() => onSelectTheme('system')}
            className={`p-3 rounded-2xl border flex flex-col items-center justify-center gap-1.5 transition-all text-center ${
              theme === 'system' 
                ? 'bg-[#151515] light:bg-[#FFFFFF] border-[#D4AF37] text-white light:text-[#171513] shadow-md font-bold' 
                : 'bg-[#101010] light:bg-[#FAF7F0] border-gray-800 light:border-[#E5E0D5] text-gray-400 light:text-[#6B6661] hover:text-white light:hover:text-[#171513]'
            }`}
          >
            <Settings className="w-4 h-4 text-gray-400" />
            <span className="text-xs font-bold">Système</span>
            <span className="text-[9px] text-gray-500 font-mono">Automatique</span>
          </button>
        </div>
      </div>

      {/* 4. SECTION 3: NOTIFICATIONS & SIGNALS */}
      <div className="p-4 rounded-3xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] shadow-sm space-y-3">
        <span className="text-xs font-black uppercase tracking-widest text-[#D4AF37] light:text-[#A98720] flex items-center gap-2 font-mono">
          <Bell className="w-4 h-4" />
          <span>NOTIFICATIONS & ALERTES</span>
        </span>

        <div className="space-y-2">
          <div className="flex items-center justify-between p-3 rounded-2xl bg-[#121212] light:bg-[#FAF7F0] border border-gray-800/80 light:border-[#E5E0D5]">
            <div>
              <span className="text-xs font-bold text-white light:text-[#171513] block">Alertes sonores d'urgence SOS</span>
              <span className="text-[10px] text-gray-400 light:text-[#6B6661]">Signaux d'avertissement sonore prioritaire</span>
            </div>
            <input 
              type="checkbox" 
              checked={soundAlerts} 
              onChange={(e) => setSoundAlerts(e.target.checked)} 
              className="w-4 h-4 accent-[#D4AF37] cursor-pointer"
            />
          </div>

          <div className="flex items-center justify-between p-3 rounded-2xl bg-[#121212] light:bg-[#FAF7F0] border border-gray-800/80 light:border-[#E5E0D5]">
            <div>
              <span className="text-xs font-bold text-white light:text-[#171513] block">Vibrations haptiques</span>
              <span className="text-[10px] text-gray-400 light:text-[#6B6661]">Rétroaction physique lors du clic d'urgence</span>
            </div>
            <input 
              type="checkbox" 
              checked={hapticFeedback} 
              onChange={(e) => setHapticFeedback(e.target.checked)} 
              className="w-4 h-4 accent-[#D4AF37] cursor-pointer"
            />
          </div>

          <div className="flex items-center justify-between p-3 rounded-2xl bg-[#121212] light:bg-[#FAF7F0] border border-gray-800/80 light:border-[#E5E0D5]">
            <div>
              <span className="text-xs font-bold text-white light:text-[#171513] block">Réponses de l'assistance AfriSOS</span>
              <span className="text-[10px] text-gray-400 light:text-[#6B6661]">Notifications lors de nouvelles réponses du support</span>
            </div>
            <input 
              type="checkbox" 
              checked={assistanceNotifs} 
              onChange={(e) => setAssistanceNotifs(e.target.checked)} 
              className="w-4 h-4 accent-[#D4AF37] cursor-pointer"
            />
          </div>

          <div className="flex items-center justify-between p-3 rounded-2xl bg-[#121212] light:bg-[#FAF7F0] border border-gray-800/80 light:border-[#E5E0D5]">
            <div>
              <span className="text-xs font-bold text-white light:text-[#171513] block">Alertes de crise territoriales</span>
              <span className="text-[10px] text-gray-400 light:text-[#6B6661]">Diffusions de sécurité de la zone {selectedCity.name}</span>
            </div>
            <input 
              type="checkbox" 
              checked={emergencyAlerts} 
              onChange={(e) => setEmergencyAlerts(e.target.checked)} 
              className="w-4 h-4 accent-[#D4AF37] cursor-pointer"
            />
          </div>
        </div>
      </div>

      {/* 5. SECTION 4: CONFIDENTIALITÉ ET SÉCURITÉ */}
      <div className="p-4 rounded-3xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] shadow-sm space-y-3">
        <span className="text-xs font-black uppercase tracking-widest text-[#D4AF37] light:text-[#A98720] flex items-center gap-2 font-mono">
          <ShieldCheck className="w-4 h-4" />
          <span>CONFIDENTIALITÉ & SÉCURITÉ</span>
        </span>

        <div className="p-3.5 rounded-2xl bg-[#121212] light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5E0D5] space-y-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Lock className="w-4 h-4 text-emerald-400" />
              <span className="text-xs font-bold text-white light:text-[#171513]">Chiffrement & Connexion Firebase SSL</span>
            </div>
            <span className="text-[9px] font-mono px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 font-bold border border-emerald-500/20">
              Chiffrement HTTPS
            </span>
          </div>

          <p className="text-[11px] text-gray-300 light:text-[#6B6661] leading-relaxed">
            Toutes vos alertes et positions géographiques sont sécurisées. Aucune donnée personnelle n'est divulguée aux tiers.
          </p>

          <div className="p-2.5 rounded-xl bg-black/50 light:bg-[#EFECE3] border border-gray-800 light:border-[#E5E0D5] flex items-center justify-between gap-2">
            <div className="truncate">
              <span className="text-[10px] text-gray-400 light:text-[#6B6661] block font-mono">Domaine actuel de l'application :</span>
              <span className="text-xs font-mono font-bold text-[#D4AF37] light:text-[#A98720] truncate block">{currentHostname}</span>
            </div>
            <button
              onClick={() => handleCopyDomain(currentHostname)}
              className="px-3 py-1.5 rounded-lg bg-[#D4AF37] text-black font-extrabold text-[11px] shrink-0 hover:bg-[#F3C649] flex items-center gap-1"
            >
              {copiedDomain === currentHostname ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedDomain === currentHostname ? 'Copié !' : 'Copier'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* 6. SECTION 5: DONNÉES, APPLICATION & CACHE */}
      <div className="p-4 rounded-3xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] shadow-sm space-y-3">
        <span className="text-xs font-black uppercase tracking-widest text-[#D4AF37] light:text-[#A98720] flex items-center gap-2 font-mono">
          <Smartphone className="w-4 h-4" />
          <span>APPLICATION & STOCKAGE LOCAL</span>
        </span>

        <div className="flex gap-2">
          {deferredPrompt && onInstallPwa && (
            <button
              onClick={onInstallPwa}
              className="flex-1 py-2.5 px-3 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#F5D061] text-black font-extrabold text-xs flex items-center justify-center gap-1.5 shadow"
            >
              <Download className="w-4 h-4" />
              <span>Installer PWA</span>
            </button>
          )}

          <button
            onClick={handleClearCache}
            className="flex-1 py-2.5 px-3 rounded-xl bg-gray-800 light:bg-[#EFECE3] text-gray-200 light:text-[#171513] hover:bg-gray-700 font-bold text-xs flex items-center justify-center gap-1.5 transition-colors"
          >
            <RefreshCw className="w-3.5 h-3.5 text-[#D4AF37]" />
            <span>{cacheCleared ? 'Cache Vidé !' : 'Vider le cache'}</span>
          </button>
        </div>

        <button
          onClick={() => {
            window.location.href = '/pwa-diagnostic';
          }}
          className="w-full py-2.5 px-3 rounded-xl bg-[#121212] light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5E0D5] text-[#D4AF37] light:text-[#A98720] font-mono font-bold text-xs flex items-center justify-center gap-2 hover:bg-black transition-all"
        >
          <Terminal className="w-4 h-4 text-[#D4AF37]" />
          <span>Ouvrir l'Outil de Diagnostic PWA (/pwa-diagnostic)</span>
        </button>
      </div>

      {/* 7. SECTION 6: SUPER FOUNDER ACCESS (if authorized) */}
      {isSuperFounder && onOpenFounderDashboard && (
        <div className="p-4 rounded-3xl bg-gradient-to-r from-[#21170A] via-[#16130B] to-[#0D121B] border-2 border-[#D4AF37]/70 shadow-[0_0_20px_rgba(212,175,55,0.2)] flex items-center justify-between gap-3 relative overflow-hidden">
          <div className="flex items-center gap-3 relative z-10">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-[#D4AF37] to-[#997819] text-black font-black flex items-center justify-center shadow-lg shrink-0">
              <Crown className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <h4 className="text-xs font-black font-serif text-[#D4AF37] uppercase tracking-wide">THE THRONE</h4>
                <span className="text-[8px] font-mono font-extrabold px-1.5 py-0.2 rounded bg-[#D4AF37]/20 text-[#D4AF37] border border-[#D4AF37]/40 uppercase">
                  SOUVERAIN
                </span>
              </div>
              <p className="text-[10px] text-gray-300 font-mono">Centre de Commandement AfriSOS</p>
            </div>
          </div>

          <button
            onClick={onOpenFounderDashboard}
            className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#F5D061] text-black font-extrabold text-xs hover:scale-105 transition-all shadow-md shrink-0 flex items-center gap-1.5"
          >
            <Crown className="w-3.5 h-3.5" />
            <span>Accéder au Trône</span>
          </button>
        </div>
      )}

      {/* 8. SECTION 7: DÉCONNEXION */}
      <div className="pt-2">
        {!isSignOutConfirming ? (
          <button
            onClick={() => setIsSignOutConfirming(true)}
            className="w-full py-3.5 px-4 rounded-2xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 font-black text-xs border border-rose-500/30 flex items-center justify-center gap-2 transition-all active:scale-[0.99]"
          >
            <LogOut className="w-4 h-4" />
            <span>Se déconnecter de la session</span>
          </button>
        ) : (
          <div className="p-4 rounded-2xl bg-rose-950/40 border border-rose-500/50 space-y-3 text-center animate-in fade-in duration-150">
            <p className="text-xs font-bold text-rose-200">
              Voulez-vous vraiment vous déconnecter ?
            </p>
            <p className="text-[11px] text-rose-300/80">
              Vous repasserez en mode Invité et vos données privées ne seront plus affichées.
            </p>
            <div className="flex gap-2 pt-1">
              <button
                onClick={() => setIsSignOutConfirming(false)}
                className="flex-1 py-2 rounded-xl bg-gray-800 text-gray-300 font-bold text-xs hover:bg-gray-700"
              >
                Annuler
              </button>
              <button
                onClick={handleSignOut}
                className="flex-1 py-2 rounded-xl bg-rose-600 text-white font-extrabold text-xs hover:bg-rose-500 shadow"
              >
                Confirmer la déconnexion
              </button>
            </div>
          </div>
        )}
      </div>

    </div>
  );
};
