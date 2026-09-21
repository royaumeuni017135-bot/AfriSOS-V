import React, { useState, useEffect } from 'react';
import { 
  ArrowLeft, 
  Settings, 
  User, 
  ShieldCheck, 
  Sliders, 
  Sun, 
  Moon, 
  Bell, 
  Smartphone, 
  RefreshCw, 
  LogOut, 
  Crown, 
  Copy, 
  Check, 
  Terminal, 
  Lock, 
  MapPin, 
  CheckCircle2, 
  AlertTriangle, 
  Radio, 
  X,
  LogIn
} from 'lucide-react';
import { SentinelleUser, CityPreset } from '../../types';
import { 
  ThemeMode, 
  getStoredPreferences, 
  savePreferences, 
  AppPreferences, 
  TextSize, 
  FontFamily 
} from '../../utils/storage';
import { useAuth } from '../../context/AuthContext';
import { LocationService } from '../../services/LocationService';

export interface SettingsViewProps {
  onBack: () => void;
  user?: SentinelleUser;
  selectedCity?: CityPreset;
  theme: ThemeMode;
  onSelectTheme: (mode: ThemeMode) => void;
  textSize: TextSize;
  onSelectTextSize: (size: TextSize) => void;
  fontFamily: FontFamily;
  onSelectFontFamily: (font: FontFamily) => void;
  onOpenFounderDashboard?: () => void;
  deferredPrompt?: any;
  onInstallPwa?: () => void;
  isSuperFounder?: boolean;
  isModal?: boolean;
}

type GpsStatusType = 'Disponible' | 'Refusée' | 'Indisponible' | 'En attente';

export const SettingsView: React.FC<SettingsViewProps> = ({
  onBack,
  user: initialUser,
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
  isSuperFounder = false,
  isModal = false
}) => {
  const { signOutUser, isGuest, signInWithGoogle, updateUserProfile, user: authUser } = useAuth();
  const currentUser = initialUser || authUser;

  // Préférences d'alertes & notifications synchronisées
  const [prefs, setPrefs] = useState<AppPreferences>(() => getStoredPreferences());

  useEffect(() => {
    const handlePrefsUpdated = (e: any) => {
      if (e.detail) {
        setPrefs(e.detail);
      }
    };
    window.addEventListener('afrisos_preferences_updated', handlePrefsUpdated);
    return () => window.removeEventListener('afrisos_preferences_updated', handlePrefsUpdated);
  }, []);

  const handleTogglePref = (key: keyof AppPreferences) => {
    const updatedValue = !prefs[key];
    const newPrefs = savePreferences({ [key]: updatedValue });
    setPrefs(newPrefs);
  };

  // État GPS réel
  const [gpsStatus, setGpsStatus] = useState<GpsStatusType>('En attente');
  const [isCheckingGps, setIsCheckingGps] = useState(false);

  useEffect(() => {
    let isMounted = true;
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      setGpsStatus('Indisponible');
      return;
    }

    if ('permissions' in navigator && navigator.permissions?.query) {
      navigator.permissions.query({ name: 'geolocation' as PermissionName }).then((permissionStatus) => {
        if (!isMounted) return;
        if (permissionStatus.state === 'granted') {
          setGpsStatus('Disponible');
        } else if (permissionStatus.state === 'denied') {
          setGpsStatus('Refusée');
        } else {
          setGpsStatus('En attente');
        }

        permissionStatus.onchange = () => {
          if (!isMounted) return;
          if (permissionStatus.state === 'granted') {
            setGpsStatus('Disponible');
          } else if (permissionStatus.state === 'denied') {
            setGpsStatus('Refusée');
          } else {
            setGpsStatus('En attente');
          }
        };
      }).catch(() => {
        if (isMounted) setGpsStatus('geolocation' in navigator ? 'En attente' : 'Indisponible');
      });
    } else {
      setGpsStatus('En attente');
    }

    return () => {
      isMounted = false;
    };
  }, []);

  const handleCheckGps = async () => {
    setIsCheckingGps(true);
    try {
      const res = await LocationService.getCurrentPosition(selectedCity);
      if (res.locationAvailable) {
        setGpsStatus('Disponible');
      } else if (res.status === 'DENIED') {
        setGpsStatus('Refusée');
      } else {
        setGpsStatus('Indisponible');
      }
    } catch {
      setGpsStatus('Indisponible');
    } finally {
      setIsCheckingGps(false);
    }
  };

  // Gestion du cache local
  const [cacheCleared, setCacheCleared] = useState(false);
  const [isConfirmingClearCache, setIsConfirmingClearCache] = useState(false);
  const [storageSize, setStorageSize] = useState<string>('0 KB');

  const handlePrepareClearCache = () => {
    try {
      const bytes = new Blob([Object.values(localStorage).join('')]).size;
      const kb = (bytes / 1024).toFixed(1);
      setStorageSize(`${kb} KB`);
    } catch {
      setStorageSize('< 1 KB');
    }
    setIsConfirmingClearCache(true);
  };

  const handleConfirmClearCache = () => {
    if ('caches' in window) {
      caches.keys().then((names) => {
        names.forEach((name) => caches.delete(name));
      });
    }
    setIsConfirmingClearCache(false);
    setCacheCleared(true);
    setTimeout(() => setCacheCleared(false), 3000);
  };

  // Gestion du profil citoyen
  const [isEditingProfile, setIsEditingProfile] = useState(false);
  const [editName, setEditName] = useState(currentUser?.name || '');
  const [editBio, setEditBio] = useState(currentUser?.bio || '');
  const [isSignOutConfirming, setIsSignOutConfirming] = useState(false);

  useEffect(() => {
    if (currentUser) {
      setEditName(currentUser.name || '');
      setEditBio(currentUser.bio || '');
    }
  }, [currentUser]);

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
    setIsSignOutConfirming(false);
    onBack();
  };

  // Outils Fondateur
  const [copiedDomain, setCopiedDomain] = useState<string | null>(null);
  const currentHostname = typeof window !== 'undefined' ? window.location.hostname : '';

  const handleCopyDomain = (domain: string) => {
    if (typeof navigator !== 'undefined') {
      navigator.clipboard.writeText(domain);
      setCopiedDomain(domain);
      setTimeout(() => setCopiedDomain(null), 2500);
    }
  };

  // État PWA
  const isStandalone = typeof window !== 'undefined' && (
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as any).standalone === true
  );

  return (
    <div className={`w-full max-w-2xl mx-auto space-y-5 animate-in fade-in duration-200 ${isModal ? 'p-3 sm:p-5' : 'px-3 sm:px-0 pb-28'}`}>
      
      {/* Entête Paramètres */}
      <div className="flex items-center justify-between pb-3 border-b border-gray-800/80 light:border-[#E5E0D5]">
        <div className="flex items-center gap-3">
          <button
            onClick={onBack}
            className="p-2.5 rounded-xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] text-gray-300 light:text-[#171513] hover:text-[#D4AF37] transition-all active:scale-95 flex items-center justify-center min-h-[44px] min-w-[44px]"
            title="Retour"
            aria-label="Retour"
          >
            {isModal ? <X className="w-5 h-5" /> : <ArrowLeft className="w-5 h-5" />}
          </button>
          <div>
            <h1 className="text-lg sm:text-xl font-black font-serif tracking-wider text-white light:text-[#171513] flex items-center gap-2">
              <Settings className="w-5 h-5 text-[#D4AF37]" />
              <span>Paramètres</span>
            </h1>
            <p className="text-xs text-gray-400 light:text-[#57524D]">
              Configuration, sécurité et accessibilité
            </p>
          </div>
        </div>

        <span className="text-[11px] font-mono px-2.5 py-1 rounded-full bg-[#D4AF37]/15 text-[#D4AF37] light:text-[#A98720] border border-[#D4AF37]/30 font-bold whitespace-nowrap">
          v1.0.4 PROD
        </span>
      </div>

      {/* ==========================================
          ① COMPTE ET IDENTITÉ
          ========================================== */}
      <div className="p-4 sm:p-5 rounded-2xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] shadow-sm space-y-4">
        <div className="flex items-center justify-between border-b border-gray-800/50 light:border-[#E5E0D5]/50 pb-2">
          <span className="text-xs font-black uppercase tracking-wider text-[#D4AF37] light:text-[#A98720] flex items-center gap-1.5">
            <User className="w-4 h-4" />
            <span>Compte & Identité</span>
          </span>
          <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
            isGuest 
              ? 'bg-amber-500/10 text-amber-400 border border-amber-500/20' 
              : 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
          }`}>
            {isGuest ? 'Mode Invité' : 'Citoyen Connecté'}
          </span>
        </div>

        {isGuest ? (
          /* MODE INVITÉ : Une seule invitation claire à la connexion */
          <div className="space-y-3 pt-1">
            <div className="p-3.5 rounded-xl bg-gray-900/60 light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5E0D5] text-xs space-y-1">
              <p className="font-bold text-gray-200 light:text-[#171513]">Session locale sans compte</p>
              <p className="text-gray-400 light:text-[#57524D] leading-relaxed">
                Vos préférences d'urgence et alertes sont conservées localement sur cet appareil. Pour certifier vos signalements et synchroniser votre réputation sentinelle, associez votre compte.
              </p>
            </div>

            <button
              onClick={signInWithGoogle}
              className="w-full py-3 px-4 rounded-xl bg-[#D4AF37] hover:bg-[#F3C649] text-black font-black text-sm flex items-center justify-center gap-2.5 shadow-md active:scale-[0.99] transition-all min-h-[48px]"
            >
              <LogIn className="w-4 h-4" />
              <span>Se connecter avec Google</span>
            </button>
          </div>
        ) : (
          /* MODE CONNECTÉ : Profil citoyen officiel et déconnexion sécurisée */
          <div className="space-y-4 pt-1">
            <div className="flex items-center gap-3.5">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#D4AF37]/30 to-amber-900/30 border border-[#D4AF37]/40 flex items-center justify-center text-lg font-black text-[#D4AF37] overflow-hidden shrink-0">
                {currentUser?.avatarUrl ? (
                  <img src={currentUser.avatarUrl} alt={currentUser.name} className="w-full h-full object-cover" />
                ) : (
                  currentUser?.name?.charAt(0).toUpperCase() || 'C'
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="text-base font-bold text-white light:text-[#171513] truncate">
                    {currentUser?.name || 'Citoyen AfriSOS'}
                  </h3>
                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#D4AF37]/20 text-[#D4AF37] border border-[#D4AF37]/30">
                    Sentinelle
                  </span>
                </div>
                <p className="text-xs text-gray-400 light:text-[#57524D] truncate">
                  {currentUser?.email}
                </p>
              </div>

              {!isEditingProfile && (
                <button
                  onClick={() => setIsEditingProfile(true)}
                  className="py-1.5 px-3 rounded-xl bg-gray-800 light:bg-[#FAF7F0] border border-gray-700 light:border-[#E5E0D5] text-xs font-bold text-gray-200 light:text-[#171513] hover:text-[#D4AF37] transition-colors min-h-[44px]"
                >
                  Éditer
                </button>
              )}
            </div>

            {/* Formulaire d'édition du profil */}
            {isEditingProfile && (
              <div className="p-3.5 rounded-xl bg-[#121212] light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5E0D5] space-y-3">
                <div>
                  <label className="block text-[11px] font-bold text-gray-400 light:text-[#57524D] uppercase tracking-wider mb-1">
                    Nom public
                  </label>
                  <input
                    type="text"
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="w-full p-2.5 rounded-lg bg-black light:bg-white border border-gray-700 light:border-[#E5E0D5] text-white light:text-[#171513] text-xs font-medium focus:border-[#D4AF37] outline-none min-h-[44px]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-gray-400 light:text-[#57524D] uppercase tracking-wider mb-1">
                    Biographie citoyenne
                  </label>
                  <textarea
                    value={editBio}
                    onChange={(e) => setEditBio(e.target.value)}
                    rows={2}
                    placeholder="Présentation ou rôle territorial..."
                    className="w-full p-2.5 rounded-lg bg-black light:bg-white border border-gray-700 light:border-[#E5E0D5] text-white light:text-[#171513] text-xs font-medium focus:border-[#D4AF37] outline-none resize-none"
                  />
                </div>
                <div className="flex gap-2 justify-end pt-1">
                  <button
                    onClick={() => setIsEditingProfile(false)}
                    className="py-2 px-3 rounded-lg bg-gray-800 text-gray-300 font-bold text-xs min-h-[44px]"
                  >
                    Annuler
                  </button>
                  <button
                    onClick={handleSaveProfile}
                    className="py-2 px-4 rounded-lg bg-[#D4AF37] text-black font-extrabold text-xs hover:bg-[#F3C649] min-h-[44px]"
                  >
                    Enregistrer
                  </button>
                </div>
              </div>
            )}

            {/* Bouton Déconnexion (Uniquement si connecté) */}
            <div className="pt-2 border-t border-gray-800/60 light:border-[#E5E0D5]/60">
              <button
                onClick={() => setIsSignOutConfirming(true)}
                className="w-full py-2.5 px-3 rounded-xl bg-red-950/20 hover:bg-red-950/30 text-red-400 border border-red-900/30 text-xs font-bold flex items-center justify-center gap-2 transition-colors min-h-[44px]"
              >
                <LogOut className="w-4 h-4" />
                <span>Se déconnecter de la session</span>
              </button>
            </div>

            {/* Dialogue de confirmation de déconnexion */}
            {isSignOutConfirming && (
              <div className="p-3.5 rounded-xl bg-black/70 light:bg-[#FAF7F0] border border-red-500/40 space-y-2.5">
                <p className="text-xs text-gray-200 light:text-[#171513] font-medium">
                  Confirmez-vous la déconnexion ? Vos alertes d'urgence et paramètres locaux seront conservés.
                </p>
                <div className="flex gap-2">
                  <button
                    onClick={() => setIsSignOutConfirming(false)}
                    className="flex-1 py-2 rounded-lg bg-gray-800 text-gray-300 font-bold text-xs min-h-[44px]"
                  >
                    Annuler
                  </button>
                  <button
                    onClick={handleSignOut}
                    className="flex-1 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-white font-extrabold text-xs min-h-[44px]"
                  >
                    Confirmer la déconnexion
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* ==========================================
          ② URGENCE, SOS ET LOCALISATION
          ========================================== */}
      <div className="p-4 sm:p-5 rounded-2xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] shadow-sm space-y-4">
        <div className="flex items-center justify-between border-b border-gray-800/50 light:border-[#E5E0D5]/50 pb-2">
          <span className="text-xs font-black uppercase tracking-wider text-[#D4AF37] light:text-[#A98720] flex items-center gap-1.5">
            <Radio className="w-4 h-4" />
            <span>Urgence, SOS & Localisation</span>
          </span>
          <span className="text-[11px] text-gray-400 light:text-[#57524D] font-mono font-bold">
            Cœur de mission
          </span>
        </div>

        {/* État réel du GPS */}
        <div className="p-3.5 rounded-xl bg-gray-900/60 light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5E0D5] space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <MapPin className="w-4 h-4 text-[#D4AF37]" />
              <span className="text-xs font-bold text-gray-200 light:text-[#171513]">État de la localisation</span>
            </div>

            <span className={`text-[11px] font-extrabold px-2.5 py-0.5 rounded-full flex items-center gap-1 ${
              gpsStatus === 'Disponible'
                ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                : gpsStatus === 'Refusée'
                ? 'bg-red-500/20 text-red-400 border border-red-500/30'
                : 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
            }`}>
              {gpsStatus === 'Disponible' && <CheckCircle2 className="w-3 h-3" />}
              {gpsStatus === 'Refusée' && <AlertTriangle className="w-3 h-3" />}
              <span>{gpsStatus}</span>
            </span>
          </div>

          <p className="text-xs text-gray-400 light:text-[#57524D] leading-relaxed">
            {gpsStatus === 'Disponible' && (
              "Capteur GPS opérationnel. Vos coordonnées précises seront transmises aux secours lors d'un déclenchement d'alerte."
            )}
            {gpsStatus === 'Refusée' && (
              "L'autorisation de géolocalisation est requise pour transmettre vos coordonnées exactes aux services de secours lors d'un SOS citoyen. Vous pouvez l'activer dans les autorisations de votre navigateur ou appareil Android."
            )}
            {gpsStatus === 'Indisponible' && (
              "Le service de localisation est momentanément inaccessible sur cet appareil ou désactivé au niveau système."
            )}
            {gpsStatus === 'En attente' && (
              "Autorisation de géolocalisation en attente. Appuyez sur Vérifier pour tester le capteur GPS de l'appareil."
            )}
          </p>

          <div className="pt-1 flex justify-end">
            <button
              onClick={handleCheckGps}
              disabled={isCheckingGps}
              className="py-2 px-3 rounded-lg bg-gray-800 light:bg-[#EFECE3] hover:bg-gray-700 text-gray-200 light:text-[#171513] text-xs font-bold transition-colors flex items-center gap-1.5 min-h-[44px]"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-[#D4AF37] ${isCheckingGps ? 'animate-spin' : ''}`} />
              <span>{isCheckingGps ? 'Test en cours...' : 'Vérifier le signal GPS'}</span>
            </button>
          </div>
        </div>

        {/* Alertes sonores SOS */}
        <div className="flex items-center justify-between p-3 rounded-xl bg-gray-900/30 light:bg-[#FAF7F0] border border-gray-800/40 light:border-[#E5E0D5]/40">
          <div className="space-y-0.5 pr-3">
            <p className="text-xs font-bold text-gray-200 light:text-[#171513]">Alertes sonores d'urgence SOS</p>
            <p className="text-[11px] text-gray-400 light:text-[#57524D] leading-tight">
              Sirène et signaux audio d'avertissement à haut volume lors d'une alerte.
            </p>
          </div>
          <button
            onClick={() => handleTogglePref('soundAlerts')}
            aria-label="Activer les alertes sonores d'urgence"
            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none min-h-[44px] items-center ${
              prefs.soundAlerts ? 'bg-[#D4AF37]' : 'bg-gray-700 light:bg-[#E5E0D5]'
            }`}
          >
            <span
              className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                prefs.soundAlerts ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        {/* Vibrations haptiques SOS */}
        <div className="flex items-center justify-between p-3 rounded-xl bg-gray-900/30 light:bg-[#FAF7F0] border border-gray-800/40 light:border-[#E5E0D5]/40">
          <div className="space-y-0.5 pr-3">
            <p className="text-xs font-bold text-gray-200 light:text-[#171513]">Vibrations haptiques d'urgence</p>
            <p className="text-[11px] text-gray-400 light:text-[#57524D] leading-tight">
              Rétroaction tactile physique immédiate lors de l'envoi d'un SOS citoyen.
            </p>
          </div>
          <button
            onClick={() => handleTogglePref('hapticFeedback')}
            aria-label="Activer les vibrations d'urgence"
            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none min-h-[44px] items-center ${
              prefs.hapticFeedback ? 'bg-[#D4AF37]' : 'bg-gray-700 light:bg-[#E5E0D5]'
            }`}
          >
            <span
              className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                prefs.hapticFeedback ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>
      </div>

      {/* ==========================================
          ③ APPARENCE ET ACCESSIBILITÉ
          ========================================== */}
      <div className="p-4 sm:p-5 rounded-2xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] shadow-sm space-y-4">
        <div className="flex items-center justify-between border-b border-gray-800/50 light:border-[#E5E0D5]/50 pb-2">
          <span className="text-xs font-black uppercase tracking-wider text-[#D4AF37] light:text-[#A98720] flex items-center gap-1.5">
            <Sliders className="w-4 h-4" />
            <span>Apparence & Accessibilité</span>
          </span>
          <span className="text-[11px] text-gray-400 light:text-[#57524D] font-mono">
            {theme === 'system' ? 'Mode Système' : theme === 'dark' ? 'Noir Premium' : 'Ivoire Premium'}
          </span>
        </div>

        {/* Thèmes officiel */}
        <div className="space-y-2">
          <label className="text-[11px] font-bold text-gray-400 light:text-[#57524D] uppercase tracking-wider">
            Thème Visuel Officiel
          </label>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <button
              onClick={() => onSelectTheme('dark')}
              className={`p-3.5 rounded-xl border text-left transition-all flex flex-col justify-between gap-1 min-h-[96px] ${
                theme === 'dark' || (theme === 'system' && typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches)
                  ? 'bg-[#151515] border-[#D4AF37] text-white shadow-md'
                  : 'bg-[#0F0F0F] border-gray-800 text-gray-400 hover:border-gray-700'
              }`}
            >
              <div className="flex items-center justify-between w-full">
                <span className="text-xs font-black">Noir Premium</span>
                <Moon className="w-4 h-4 text-[#D4AF37]" />
              </div>
              <p className="text-[11px] text-gray-400 leading-snug">
                Noir profond OLED, contrastes dorés de haute visibilité nocturne.
              </p>
            </button>

            <button
              onClick={() => onSelectTheme('light')}
              className={`p-3.5 rounded-xl border text-left transition-all flex flex-col justify-between gap-1 min-h-[96px] ${
                theme === 'light' || (theme === 'system' && typeof window !== 'undefined' && window.matchMedia && !window.matchMedia('(prefers-color-scheme: dark)').matches)
                  ? 'bg-white border-[#D4AF37] text-[#171513] shadow-md'
                  : 'bg-[#1A1A1A] light:bg-[#FAF7F0] border-gray-800 light:border-[#E5E0D5] text-gray-400 hover:border-gray-700'
              }`}
            >
              <div className="flex items-center justify-between w-full">
                <span className="text-xs font-black light:text-[#171513]">Ivoire Premium</span>
                <Sun className="w-4 h-4 text-[#D4AF37]" />
              </div>
              <p className="text-[11px] text-gray-400 light:text-[#57524D] leading-snug">
                Ivoire chaleureux et accents dorés, lisibilité optimale en plein soleil.
              </p>
            </button>
          </div>

          {/* Toggle Suivre le système */}
          <div className="flex items-center justify-between p-3 rounded-xl bg-gray-900/40 light:bg-[#FAF7F0] border border-gray-800/40 light:border-[#E5E0D5]/40 mt-2">
            <span className="text-xs text-gray-300 light:text-[#171513]">Suivre les préférences du système</span>
            <button
              onClick={() => onSelectTheme(theme === 'system' ? 'dark' : 'system')}
              aria-label="Suivre le thème du système"
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none min-h-[44px] items-center ${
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

        {/* Taille du texte */}
        <div className="space-y-2 pt-2 border-t border-gray-800/60 light:border-[#E5E0D5]/60">
          <label className="text-[11px] font-bold text-gray-400 light:text-[#57524D] uppercase tracking-wider">
            Taille des Caractères
          </label>
          <div className="grid grid-cols-3 gap-2">
            {(['compact', 'standard', 'grand'] as const).map((size) => (
              <button
                key={size}
                onClick={() => onSelectTextSize(size)}
                className={`py-2.5 px-2 rounded-xl border text-center transition-all text-xs font-bold capitalize min-h-[44px] flex items-center justify-center ${
                  textSize === size
                    ? 'bg-[#D4AF37]/15 border-[#D4AF37] text-[#D4AF37] light:text-[#A98720] shadow-sm'
                    : 'bg-gray-900/50 light:bg-[#FAF7F0] border-gray-800 light:border-[#E5E0D5] text-gray-400 hover:text-white'
                }`}
              >
                {size === 'compact' ? 'Compact 85%' : size === 'standard' ? 'Standard 100%' : 'Grand 115%'}
              </button>
            ))}
          </div>
        </div>

        {/* Typographie supportée */}
        <div className="space-y-2 pt-2 border-t border-gray-800/60 light:border-[#E5E0D5]/60">
          <label className="text-[11px] font-bold text-gray-400 light:text-[#57524D] uppercase tracking-wider">
            Typographie d'Interface
          </label>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {[
              { id: 'inter', label: 'Inter' },
              { id: 'roboto', label: 'Roboto' },
              { id: 'jakarta', label: 'Plus Jakarta' },
              { id: 'system', label: 'Système' }
            ].map((font) => (
              <button
                key={font.id}
                onClick={() => onSelectFontFamily(font.id as FontFamily)}
                className={`py-2.5 px-2 rounded-xl border text-center transition-all text-xs font-bold min-h-[44px] flex items-center justify-center ${
                  fontFamily === font.id
                    ? 'bg-[#D4AF37]/15 border-[#D4AF37] text-[#D4AF37] light:text-[#A98720]'
                    : 'bg-gray-900/50 light:bg-[#FAF7F0] border-gray-800 light:border-[#E5E0D5] text-gray-400 hover:text-white'
                }`}
              >
                {font.label}
              </button>
            ))}
          </div>
        </div>

        {/* Aperçu textuel passif (AUCUN BOUTON DÉCORATIF) */}
        <div className="p-3.5 rounded-xl bg-gray-900/40 light:bg-[#FAF7F0] border border-gray-800/60 light:border-[#E5E0D5]/60 space-y-1">
          <span className="text-[10px] font-black uppercase tracking-wider text-gray-400 light:text-[#57524D]">
            Aperçu textuel dynamique
          </span>
          <p className="text-xs text-gray-300 light:text-[#171513] leading-relaxed">
            « Signal d'urgence citoyenne : assistance géolocalisée et transmission prioritaire. »
          </p>
        </div>
      </div>

      {/* ==========================================
          ④ ALERTES ET NOTIFICATIONS
          ========================================== */}
      <div className="p-4 sm:p-5 rounded-2xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] shadow-sm space-y-4">
        <div className="flex items-center justify-between border-b border-gray-800/50 light:border-[#E5E0D5]/50 pb-2">
          <span className="text-xs font-black uppercase tracking-wider text-[#D4AF37] light:text-[#A98720] flex items-center gap-1.5">
            <Bell className="w-4 h-4" />
            <span>Alertes & Notifications</span>
          </span>
          <span className="text-[11px] text-gray-400 light:text-[#57524D] font-mono">
            Canaux actifs
          </span>
        </div>

        {/* Réponses de l'assistance */}
        <div className="flex items-center justify-between p-3 rounded-xl bg-gray-900/30 light:bg-[#FAF7F0] border border-gray-800/40 light:border-[#E5E0D5]/40">
          <div className="space-y-0.5 pr-3">
            <p className="text-xs font-bold text-gray-200 light:text-[#171513]">Réponses de l'assistance citoyenne</p>
            <p className="text-[11px] text-gray-400 light:text-[#57524D] leading-tight">
              Recevoir une notification prioritaire lors d'une réponse de la cellule de crise ou des sentinelles.
            </p>
          </div>
          <button
            onClick={() => handleTogglePref('assistanceNotifs')}
            aria-label="Activer les notifications d'assistance"
            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none min-h-[44px] items-center ${
              prefs.assistanceNotifs ? 'bg-[#D4AF37]' : 'bg-gray-700 light:bg-[#E5E0D5]'
            }`}
          >
            <span
              className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                prefs.assistanceNotifs ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        {/* Alertes de crise territoriales */}
        <div className="flex items-center justify-between p-3 rounded-xl bg-gray-900/30 light:bg-[#FAF7F0] border border-gray-800/40 light:border-[#E5E0D5]/40">
          <div className="space-y-0.5 pr-3">
            <p className="text-xs font-bold text-gray-200 light:text-[#171513]">Alertes territoriales de crise</p>
            <p className="text-[11px] text-gray-400 light:text-[#57524D] leading-tight">
              Diffusions géolocalisées et bulletins officiels de vigilance pour {selectedCity?.name || 'votre secteur'}.
            </p>
          </div>
          <button
            onClick={() => handleTogglePref('emergencyAlerts')}
            aria-label="Activer les alertes de crise territoriales"
            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none min-h-[44px] items-center ${
              prefs.emergencyAlerts ? 'bg-[#D4AF37]' : 'bg-gray-700 light:bg-[#E5E0D5]'
            }`}
          >
            <span
              className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                prefs.emergencyAlerts ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>
      </div>

      {/* ==========================================
          ⑤ CONFIDENTIALITÉ ET SÉCURITÉ
          ========================================== */}
      <div className="p-4 sm:p-5 rounded-2xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] shadow-sm space-y-4">
        <div className="flex items-center justify-between border-b border-gray-800/50 light:border-[#E5E0D5]/50 pb-2">
          <span className="text-xs font-black uppercase tracking-wider text-[#D4AF37] light:text-[#A98720] flex items-center gap-1.5">
            <Lock className="w-4 h-4" />
            <span>Confidentialité & Sécurité</span>
          </span>
          <span className="text-[11px] text-gray-400 light:text-[#57524D] font-mono">
            Vérifiable
          </span>
        </div>

        <div className="space-y-2.5">
          <div className="p-3 rounded-xl bg-gray-900/40 light:bg-[#FAF7F0] border border-gray-800/50 light:border-[#E5E0D5]/50 text-xs space-y-1">
            <p className="font-bold text-gray-200 light:text-[#171513] flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-[#D4AF37]" />
              <span>Transmission de position ciblée</span>
            </p>
            <p className="text-gray-400 light:text-[#57524D] leading-relaxed">
              Vos coordonnées géographiques ne sont transmises aux secours que lors d'un déclenchement actif d'un signal SOS ou de la protection de trajet. Aucune géolocalisation permanente en arrière-plan n'est effectuée à des fins commerciales.
            </p>
          </div>

          <div className="p-3 rounded-xl bg-gray-900/40 light:bg-[#FAF7F0] border border-gray-800/50 light:border-[#E5E0D5]/50 text-xs space-y-1">
            <p className="font-bold text-gray-200 light:text-[#171513] flex items-center gap-1.5">
              <Lock className="w-4 h-4 text-[#D4AF37]" />
              <span>Chiffrement en transit HTTPS (TLS 1.3)</span>
            </p>
            <p className="text-gray-400 light:text-[#57524D] leading-relaxed">
              Toutes les données échangées entre votre terminal et l'infrastructure AfriSOS sont chiffrées selon les standards de sécurité web actuels.
            </p>
          </div>
        </div>
      </div>

      {/* ==========================================
          ⑥ APPLICATION ET DONNÉES
          ========================================== */}
      <div className="p-4 sm:p-5 rounded-2xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] shadow-sm space-y-4">
        <div className="flex items-center justify-between border-b border-gray-800/50 light:border-[#E5E0D5]/50 pb-2">
          <span className="text-xs font-black uppercase tracking-wider text-[#D4AF37] light:text-[#A98720] flex items-center gap-1.5">
            <Smartphone className="w-4 h-4" />
            <span>Application & Données</span>
          </span>
          <span className="text-[11px] text-gray-400 light:text-[#57524D] font-mono">
            Stockage local
          </span>
        </div>

        {/* Installation PWA */}
        <div className="p-3.5 rounded-xl bg-gray-900/40 light:bg-[#FAF7F0] border border-gray-800/50 light:border-[#E5E0D5]/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-xs font-bold text-gray-200 light:text-[#171513]">Installation sur l'appareil</p>
            <p className="text-[11px] text-gray-400 light:text-[#57524D]">
              {isStandalone
                ? "L'application est installée en mode autonome PWA sur cet appareil."
                : deferredPrompt
                ? "Installez AfriSOS sur votre écran d'accueil Android pour un accès immédiat hors-ligne."
                : "Accessible sur Android via le menu ⋮ de votre navigateur « Ajouter à l'écran d'accueil »."}
            </p>
          </div>

          {!isStandalone && deferredPrompt && onInstallPwa && (
            <button
              onClick={onInstallPwa}
              className="py-2 px-4 rounded-xl bg-[#D4AF37] hover:bg-[#F3C649] text-black font-black text-xs shrink-0 transition-transform active:scale-95 shadow min-h-[44px]"
            >
              Installer
            </button>
          )}

          {isStandalone && (
            <span className="text-[10px] font-bold px-2 py-1 rounded-md bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 whitespace-nowrap self-start sm:self-center">
              Installée
            </span>
          )}
        </div>

        {/* Vider le cache local */}
        <div className="space-y-2">
          <button
            onClick={handlePrepareClearCache}
            className="w-full py-2.5 px-4 rounded-xl bg-gray-800/80 light:bg-[#FAF7F0] border border-gray-700 light:border-[#E5E0D5] text-gray-200 light:text-[#171513] hover:bg-gray-700 font-bold text-xs flex items-center justify-center gap-2 transition-colors min-h-[44px]"
          >
            <RefreshCw className="w-4 h-4 text-[#D4AF37]" />
            <span>{cacheCleared ? 'Cache local vidé avec succès !' : 'Vider le cache hors-ligne'}</span>
          </button>

          {isConfirmingClearCache && (
            <div className="p-3.5 rounded-xl bg-[#121212] light:bg-[#FAF7F0] border border-[#D4AF37]/50 space-y-2.5 animate-in fade-in duration-150">
              <div className="flex items-center justify-between text-xs">
                <span className="font-black text-[#D4AF37] uppercase tracking-wider">Nettoyage du Cache</span>
                <span className="font-mono text-gray-400 light:text-[#57524D]">{storageSize}</span>
              </div>
              <p className="text-xs text-gray-300 light:text-[#57524D] leading-snug">
                Supprimer les ressources statiques et caches réseau hors-ligne du Service Worker ? Vos préférences et votre session seront conservées.
              </p>
              <div className="flex gap-2 pt-1">
                <button
                  onClick={() => setIsConfirmingClearCache(false)}
                  className="flex-1 py-2 rounded-lg bg-gray-800 text-gray-300 font-bold text-xs hover:bg-gray-700 min-h-[44px]"
                >
                  Annuler
                </button>
                <button
                  onClick={handleConfirmClearCache}
                  className="flex-1 py-2 rounded-lg bg-[#D4AF37] text-black font-extrabold text-xs hover:bg-[#F3C649] min-h-[44px]"
                >
                  Confirmer le nettoyage
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ==========================================
          ⑦ FONDATEUR (Strictement réservé à isSuperFounder)
          ========================================== */}
      {isSuperFounder && (
        <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-b from-[#141004] to-[#0A0A0A] light:from-[#FFFDF5] light:to-[#FAF7F0] border border-[#D4AF37]/40 shadow-lg space-y-4">
          <div className="flex items-center justify-between border-b border-[#D4AF37]/30 pb-2">
            <span className="text-xs font-black uppercase tracking-wider text-[#D4AF37] flex items-center gap-1.5">
              <Crown className="w-4 h-4" />
              <span>Console Souveraine Fondateur</span>
            </span>
            <span className="text-[10px] font-mono font-black px-2 py-0.5 rounded bg-[#D4AF37]/20 text-[#D4AF37] border border-[#D4AF37]/40">
              SUPER FOUNDER
            </span>
          </div>

          <div className="space-y-3">
            {/* The Throne access */}
            {onOpenFounderDashboard && (
              <button
                onClick={onOpenFounderDashboard}
                className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#AA7C11] hover:brightness-110 text-black font-black text-xs flex items-center justify-center gap-2 shadow-md transition-all active:scale-[0.99] min-h-[44px]"
              >
                <Crown className="w-4 h-4" />
                <span>Accéder à THE THRONE (Founder Center)</span>
              </button>
            )}

            {/* Outil technique : Diagnostic PWA réservé au Fondateur */}
            <button
              onClick={() => { window.location.href = '/pwa-diagnostic'; }}
              className="w-full py-2.5 px-4 rounded-xl bg-black/60 light:bg-white border border-[#D4AF37]/30 hover:border-[#D4AF37] text-gray-200 light:text-[#171513] font-bold text-xs flex items-center justify-center gap-2 transition-colors min-h-[44px]"
            >
              <Terminal className="w-4 h-4 text-[#D4AF37]" />
              <span>Outils de Diagnostic & Conformité PWA</span>
            </button>

            {/* Outil technique : Hôte vérifié Firebase réservé au Fondateur */}
            <div className="p-3 rounded-xl bg-black/60 light:bg-white border border-gray-800/80 light:border-[#E5E0D5] flex items-center justify-between gap-2">
              <div className="min-w-0 flex-1">
                <span className="text-[10px] uppercase font-mono text-gray-400 light:text-[#57524D] block">
                  Hôte vérifié (Firebase Console)
                </span>
                <span className="text-xs font-mono font-bold text-white light:text-[#171513] truncate block">
                  {currentHostname}
                </span>
              </div>
              <button
                onClick={() => handleCopyDomain(currentHostname)}
                className="py-1.5 px-2.5 rounded-lg bg-[#D4AF37]/20 border border-[#D4AF37]/40 hover:bg-[#D4AF37]/30 text-[#D4AF37] text-xs font-bold flex items-center gap-1 transition-colors min-h-[44px]"
              >
                {copiedDomain === currentHostname ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedDomain === currentHostname ? 'Copié' : 'Copier'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
