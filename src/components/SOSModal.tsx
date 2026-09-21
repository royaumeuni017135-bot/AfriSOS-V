import React, { useState, useEffect, useRef } from 'react';
import { 
  X, 
  PhoneCall, 
  Share2, 
  Check, 
  ShieldAlert, 
  MapPin, 
  AlertOctagon,
  Users,
  Battery,
  BatteryCharging,
  Wifi,
  WifiOff,
  UserPlus,
  Trash2,
  Send,
  MessageSquare,
  AlertTriangle,
  RefreshCw,
  CheckCircle2,
  Clock,
  Navigation
} from 'lucide-react';
import { CityPreset, SOSAlertData, EmergencyContact, SOSEmergencyType, SOSStatus } from '../types';
import { LocationService, PositionResult } from '../services/LocationService';
import { DeviceStatusService, DeviceStatus } from '../services/DeviceStatusService';
import { SOSRepository } from '../repositories/SOSRepository';
import { EmergencyContactRepository } from '../repositories/EmergencyContactRepository';
import { UserRepository } from '../repositories/UserRepository';
import { auth } from '../config/firebase';
import { ShareLocationService } from '../services/ShareLocationService';

interface SOSModalProps {
  isOpen: boolean;
  onClose: () => void;
  selectedCity: CityPreset;
  onViewOnMap?: (lat: number, lng: number) => void;
}

export const SOSModal: React.FC<SOSModalProps> = ({
  isOpen,
  onClose,
  selectedCity,
  onViewOnMap
}) => {
  // SOS State
  const [activeSOS, setActiveSOS] = useState<SOSAlertData | null>(null);
  const [contacts, setContacts] = useState<EmergencyContact[]>([]);
  const [selectedEmergencyType, setSelectedEmergencyType] = useState<SOSEmergencyType>('SECURITY');
  
  // Anti-accidental trigger countdown
  const [isCountingDown, setIsCountingDown] = useState(false);
  const [countdown, setCountdown] = useState(3);
  const countdownTimerRef = useRef<any>(null);

  // Live Position & Device Status
  const [positionResult, setPositionResult] = useState<PositionResult | null>(null);
  const [deviceStatus, setDeviceStatus] = useState<DeviceStatus | null>(null);
  const [isLoadingStatus, setIsLoadingStatus] = useState(false);

  // Emergency Contacts Manager Modal state
  const [showAddContact, setShowAddContact] = useState(false);
  const [newContactName, setNewContactName] = useState('');
  const [newContactRelation, setNewContactRelation] = useState('Proche');
  const [newContactPhone, setNewContactPhone] = useState('');

  // Notifications & Feedback Toast
  const [noticeMessage, setNoticeMessage] = useState<string | null>(null);
  const [copiedGps, setCopiedGps] = useState(false);
  const [isSharingLocation, setIsSharingLocation] = useState(false);

  // Load active SOS and initial device/position data on open
  useEffect(() => {
    if (!isOpen) return;

    // Load active SOS if exists
    const currentActive = SOSRepository.getActiveSOS();
    setActiveSOS(currentActive);

    // Load contacts
    setContacts(EmergencyContactRepository.getAll());

    // Fetch initial device & location status
    refreshStatus();
  }, [isOpen, selectedCity]);

  // Clean timer on unmount
  useEffect(() => {
    return () => {
      if (countdownTimerRef.current) clearInterval(countdownTimerRef.current);
    };
  }, []);

  const refreshStatus = async () => {
    setIsLoadingStatus(true);
    try {
      const [pos, dev] = await Promise.all([
        LocationService.getCurrentPosition(selectedCity),
        DeviceStatusService.getDeviceStatus()
      ]);
      setPositionResult(pos);
      setDeviceStatus(dev);
    } catch (e) {
      console.warn('[SOSModal] Refresh status warning:', e);
    } finally {
      setIsLoadingStatus(false);
    }
  };

  if (!isOpen) return null;

  // Emergency phone numbers mapping per country / city (Côte d'Ivoire)
  const emergencyNumbers = {
    Abidjan: { ambulance: '185', police: '170 / 111', fire: '180' },
    Yamoussoukro: { ambulance: '185', police: '170', fire: '180' }
  }[selectedCity.name] || { ambulance: '185', police: '170 / 111', fire: '180' };

  // Generate structured SOS message string
  const user = UserRepository.get();
  const hasGps = positionResult?.locationAvailable;
  const currentLat = positionResult?.lat ?? selectedCity.lat;
  const currentLng = positionResult?.lng ?? selectedCity.lng;
  const accuracyStr = positionResult?.accuracy ? `±${positionResult.accuracy}m` : 'Indisponible';
  const mapsUrl = hasGps ? `https://maps.google.com/?q=${currentLat.toFixed(5)},${currentLng.toFixed(5)}` : 'Non disponible (GPS désactivé ou indisponible)';
  
  const structuredMessage = `🚨 SOS AFRISOS - ALERTE D'URGENCE DE SÉCURITÉ 🚨

Utilisateur : ${user.name} (${user.email || 'Membre AfriSOS'})
Ville : ${selectedCity.name}
📍 Position : ${positionResult?.addressName || 'Position GPS indisponible'}
Coordonnées GPS : ${hasGps ? `${currentLat.toFixed(5)}, ${currentLng.toFixed(5)} (Précision : ${accuracyStr})` : 'Position GPS indisponible'}
Carte GPS : ${mapsUrl}

🕒 Heure : ${new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
🔋 Batterie : ${deviceStatus?.batteryAvailable ? `${deviceStatus.batteryLevel}%` : 'Non disponible'}
📡 Connexion : ${deviceStatus?.networkStatus === 'online' ? 'Connecté 📡' : 'Hors Ligne 📴'}

Ceci est un message d'urgence généré via l'application AfriSOS. Merci d'intervenir ou de contacter les secours.`;

  // Start anti-accidental countdown
  const startTriggerCountdown = () => {
    setIsCountingDown(true);
    setCountdown(3);

    if (countdownTimerRef.current) clearInterval(countdownTimerRef.current);

    let current = 3;
    countdownTimerRef.current = setInterval(() => {
      current -= 1;
      setCountdown(current);
      if (current <= 0) {
        clearInterval(countdownTimerRef.current);
        setIsCountingDown(false);
        executeTriggerSOS();
      }
    }, 1000);
  };

  const cancelCountdown = () => {
    if (countdownTimerRef.current) clearInterval(countdownTimerRef.current);
    setIsCountingDown(false);
    setCountdown(3);
    setNoticeMessage("Déclenchement du SOS annulé.");
    setTimeout(() => setNoticeMessage(null), 3000);
  };

  // Execute SOS Triggering
  const executeTriggerSOS = async () => {
    setIsLoadingStatus(true);
    try {
      const pos = positionResult || await LocationService.getCurrentPosition(selectedCity);
      const dev = deviceStatus || await DeviceStatusService.getDeviceStatus();

      const created = await SOSRepository.triggerSOS({
        emergencyType: selectedEmergencyType,
        cityPreset: selectedCity,
        locationData: pos,
        deviceStatus: dev,
        emergencyContactsNotified: contacts.map(c => c.id)
      });

      setActiveSOS(created);
      setNoticeMessage(
        created.networkStatus === 'online'
          ? "🚨 SOS ACTIF ! Alerte transmise au réseau et au centre de commande."
          : "📴 SOS ACTIF EN MODE HORS LIGNE ! Alerte enregistrée localement, synchro auto dès reconnexion."
      );
      setTimeout(() => setNoticeMessage(null), 5000);
    } catch (e) {
      console.error('[SOSModal] Trigger error:', e);
    } finally {
      setIsLoadingStatus(false);
    }
  };

  // Resolve active SOS
  const handleResolveSOS = async () => {
    if (!activeSOS) return;
    const resolved = await SOSRepository.resolveSOS(activeSOS.id, "SOS clôturé par l'utilisateur (en sécurité).");
    setActiveSOS(null);
    setNoticeMessage("🟢 SOS clôturé avec succès. Vous êtes en sécurité.");
    setTimeout(() => setNoticeMessage(null), 4000);
  };

  // Trigger Phone Call
  const triggerEmergencyCall = (type: string, number: string) => {
    const rawNumber = number.split('/')[0].trim();
    setNoticeMessage(`Lancement de l'appel d'urgence vers ${type} (${rawNumber})...`);
    window.location.href = `tel:${rawNumber}`;
    setTimeout(() => setNoticeMessage(null), 4000);
  };

  // Partage de position sécurisé AfriSOS (Phase 3)
  const handleShareGps = async () => {
    // 1-5. Vérification stricte d'une position GPS RÉELLE et valide
    const isRealGpsAvailable = Boolean(
      positionResult &&
      positionResult.locationAvailable &&
      typeof positionResult.lat === 'number' &&
      typeof positionResult.lng === 'number' &&
      Number.isFinite(positionResult.lat) &&
      Number.isFinite(positionResult.lng) &&
      !(positionResult.lat === 0 && positionResult.lng === 0) &&
      positionResult.lat >= -90 &&
      positionResult.lat <= 90 &&
      positionResult.lng >= -180 &&
      positionResult.lng <= 180 &&
      typeof positionResult.accuracy === 'number' &&
      Number.isFinite(positionResult.accuracy)
    );

    if (!isRealGpsAvailable || !positionResult) {
      setNoticeMessage("Position GPS indisponible. Activez votre localisation puis réessayez.");
      setTimeout(() => setNoticeMessage(null), 4000);
      return;
    }

    // 7-8. Identification stricte de l'utilisateur (Firebase authentifié prioritaire)
    const currentAuthUser = auth?.currentUser;
    const userId = currentAuthUser?.uid || user.id;
    const userName = currentAuthUser?.displayName?.trim() || undefined;

    try {
      setIsSharingLocation(true);

      // 6 & 9. Création du partage sécurisé avec durée 15 minutes par défaut
      const shared = await ShareLocationService.createShare(
        positionResult,
        userId,
        userName,
        15
      );

      // 10. Récupération de l'URL sécurisée AfriSOS
      const sharePath = ShareLocationService.getShareUrl(shared.shareId);
      const shareUrl = typeof window !== 'undefined' && window.location?.origin
        ? `${window.location.origin}${sharePath}`
        : sharePath;

      const shareTitle = "SOS AfriSOS - Position d'urgence";
      const shareText = "Position d'urgence partagée en direct via AfriSOS (valable 15 min).";

      // 2. Partage Android : priorité navigator.share()
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        try {
          await navigator.share({
            title: shareTitle,
            text: shareText,
            url: shareUrl
          });
          setNoticeMessage("Position partagée avec succès.");
          setTimeout(() => setNoticeMessage(null), 3000);
        } catch (shareErr: any) {
          // Si l'utilisateur n'a pas simplement annulé la boîte de dialogue native
          if (shareErr?.name !== 'AbortError') {
            await copyShareLink(shareUrl);
          }
        }
      } else {
        // Fallback si navigator.share n'est pas disponible : copie dans le presse-papier
        await copyShareLink(shareUrl);
      }
    } catch (err) {
      console.error('[SOSModal] Erreur création partage position:', err);
      setNoticeMessage("Erreur lors de la génération du partage de position.");
      setTimeout(() => setNoticeMessage(null), 4000);
    } finally {
      setIsSharingLocation(false);
    }
  };

  const copyShareLink = async (url: string) => {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
      }
      setCopiedGps(true);
      setNoticeMessage("Lien de position copié !");
      setTimeout(() => {
        setCopiedGps(false);
        setNoticeMessage(null);
      }, 3000);
    } catch {
      setNoticeMessage(`Lien : ${url}`);
      setTimeout(() => setNoticeMessage(null), 5000);
    }
  };

  // Add Emergency Contact
  const handleAddContact = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newContactName.trim() || !newContactPhone.trim()) return;

    const updated = EmergencyContactRepository.add({
      name: newContactName.trim(),
      relation: newContactRelation,
      phone: newContactPhone.trim(),
      whatsappEnabled: true
    });

    setContacts(updated);
    setNewContactName('');
    setNewContactPhone('');
    setShowAddContact(false);
    setNoticeMessage("Contact d'urgence ajouté avec succès.");
    setTimeout(() => setNoticeMessage(null), 3000);
  };

  // Remove Contact
  const handleRemoveContact = (id: string) => {
    const updated = EmergencyContactRepository.remove(id);
    setContacts(updated);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 light:bg-black/45 backdrop-blur-md p-0 sm:p-4 animate-in fade-in duration-200">
      <div 
        className="w-full max-w-lg bg-[#0A0A0A] light:bg-[#FFFDF8] text-white light:text-[#171513] border border-red-500/40 light:border-red-400/50 rounded-t-3xl sm:rounded-3xl p-4 sm:p-5 shadow-2xl relative overflow-hidden max-h-[94vh] overflow-y-auto font-sans"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Emergency Glow Accent */}
        <div className={`absolute top-0 left-0 right-0 h-1.5 transition-all ${
          activeSOS ? 'bg-red-600 animate-pulse' : 'bg-gradient-to-r from-red-600 via-[#D4AF37] to-red-600'
        }`} />

        {/* 1. EN-TÊTE COMPACT */}
        <div className="flex items-center justify-between border-b border-white/10 light:border-[#E5E0D5] pb-3 mb-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-red-600/15 border border-red-500/40 text-red-500 shrink-0 flex items-center justify-center">
              <ShieldAlert className="w-5 h-5 animate-pulse" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-black tracking-wide text-white light:text-[#171513] flex items-center gap-2 font-serif truncate">
                <span className="text-red-500">🔴</span> URGENCE AFRISOS
                <span className="text-[9px] px-2 py-0.5 rounded-full bg-red-600 text-white uppercase font-mono font-extrabold shrink-0">
                  {activeSOS ? '🚨 EN COURS' : 'PRÊT'}
                </span>
              </h2>
              <p className="text-xs text-gray-400 light:text-[#57524D] truncate">
                {selectedCity.name} • {deviceStatus?.networkStatus === 'online' ? '📡 En ligne' : '📴 Hors ligne'} • {deviceStatus?.batteryAvailable ? `🔋 ${deviceStatus.batteryLevel}%` : '🔋 --'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Fermer"
            className="w-9 h-9 rounded-full bg-white/5 light:bg-[#F7F4EC] text-gray-400 light:text-[#57524D] hover:text-white light:hover:text-[#171513] border border-white/10 light:border-[#E5E0D5] flex items-center justify-center active:scale-95 transition-all shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Notice Toast */}
        {noticeMessage && (
          <div className="mb-3 p-3 rounded-2xl bg-[#141414] light:bg-[#F7F4EC] border border-[#D4AF37]/50 light:border-[#D4AF37]/50 text-[#D4AF37] light:text-[#A98720] text-xs font-semibold flex items-center justify-between gap-2 animate-in fade-in">
            <div className="flex items-center gap-2">
              <AlertOctagon className="w-4 h-4 shrink-0 text-[#D4AF37] light:text-[#A98720]" />
              <span>{noticeMessage}</span>
            </div>
            <button onClick={() => setNoticeMessage(null)} className="text-gray-400 light:text-[#57524D] hover:text-white light:hover:text-[#171513] cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* 2. PRIORITÉ ABSOLUE : ALERTE SOS */}
        <div className="mb-4">
          {activeSOS ? (
            <div className="p-4 rounded-2xl bg-gradient-to-b from-red-950/50 via-[#120808] to-[#0F0D0D] light:from-red-50 light:via-[#FFFDF8] light:to-[#F7F4EC] border border-red-500/60 light:border-red-300 space-y-3 shadow-lg">
              <div className="flex items-center justify-between border-b border-red-900/50 light:border-red-200 pb-2">
                <div className="flex items-center gap-2">
                  <span className="relative flex h-3 w-3">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-3 w-3 bg-red-500"></span>
                  </span>
                  <span className="text-xs font-black text-red-400 light:text-red-700 uppercase tracking-wider font-mono">
                    🚨 SOS ACTIF — EN MISSION
                  </span>
                </div>
                <span className="text-[10px] font-mono font-bold text-gray-300 light:text-[#57524D] bg-black/60 light:bg-white px-2 py-0.5 rounded-lg border border-red-900/40 light:border-red-200">
                  #{activeSOS.id.slice(-6)}
                </span>
              </div>

              {/* Progression Claire */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-[10px] font-mono">
                <div className="p-2 rounded-xl text-center font-bold bg-red-500/20 light:bg-red-100 text-red-300 light:text-red-900 border border-red-500/50 light:border-red-200">
                  1. Position acquise
                </div>
                <div className="p-2 rounded-xl text-center font-bold bg-red-500/20 light:bg-red-100 text-red-300 light:text-red-900 border border-red-500/50 light:border-red-200">
                  2. Alerte enregistrée
                </div>
                <div className={`p-2 rounded-xl text-center font-bold border ${
                  activeSOS.status === 'TRANSMITTING' ? 'bg-amber-500/20 light:bg-amber-100 text-amber-300 light:text-amber-900 border-amber-500/50 light:border-amber-200 animate-pulse' : 'bg-emerald-500/20 light:bg-emerald-100 text-emerald-300 light:text-emerald-900 border-emerald-500/50 light:border-emerald-200'
                }`}>
                  3. Transmission
                </div>
                <div className="p-2 rounded-xl text-center font-bold bg-emerald-500/20 light:bg-emerald-100 text-emerald-300 light:text-emerald-900 border border-emerald-500/50 light:border-emerald-200">
                  4. Proches alertés
                </div>
              </div>

              <div className="flex gap-2 pt-1">
                {onViewOnMap && activeSOS.location && (
                  <button
                    onClick={() => {
                      onViewOnMap(activeSOS.location!.lat, activeSOS.location!.lng);
                      onClose();
                    }}
                    className="flex-1 min-h-[44px] py-2.5 px-3 rounded-xl bg-[#141414] light:bg-[#F7F4EC] hover:bg-[#1A1A1A] text-white light:text-[#171513] font-bold text-xs flex items-center justify-center gap-1.5 border border-white/10 light:border-[#E5E0D5] active:scale-[0.98] transition-all cursor-pointer"
                  >
                    <Navigation className="w-3.5 h-3.5 text-[#D4AF37] light:text-[#A98720]" />
                    <span>Voir sur la Carte</span>
                  </button>
                )}
                <button
                  onClick={handleResolveSOS}
                  className="flex-1 min-h-[44px] py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs flex items-center justify-center gap-1.5 shadow active:scale-[0.98] transition-all cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Clôturer (En sécurité)</span>
                </button>
              </div>
            </div>
          ) : isCountingDown ? (
            <div className="p-5 rounded-2xl bg-gradient-to-br from-red-950 via-red-900 to-black border-2 border-red-500 text-center space-y-4 shadow-2xl animate-in zoom-in-95">
              <div className="space-y-1">
                <span className="text-xs uppercase font-extrabold tracking-widest text-red-300 font-mono">
                  ⚠️ DÉCLENCHEMENT D'URGENCE DANS...
                </span>
                <div className="text-5xl font-black text-white font-mono animate-bounce my-2">
                  {countdown} s
                </div>
                <p className="text-xs text-gray-300">
                  Acquisition GPS et préparation de la diffusion multi-canaux.
                </p>
              </div>
              <button
                onClick={cancelCountdown}
                className="w-full min-h-[48px] py-3 rounded-2xl bg-white text-black hover:bg-gray-200 font-black text-sm shadow-xl active:scale-[0.98] transition-all uppercase tracking-wider cursor-pointer"
              >
                🛑 ANNULER L'ALERTE IMMÉDIATEMENT
              </button>
            </div>
          ) : (
            <div className="p-4 rounded-2xl bg-[#141414] light:bg-[#F7F4EC] border border-white/10 light:border-[#E5E0D5] space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold uppercase tracking-wider text-gray-300 light:text-[#171513] font-serif">
                  🚨 ALERTE SOS & TYPE D'URGENCE
                </span>
                <span className="text-[10px] text-gray-400 light:text-[#57524D]">Appuyer pour déclencher</span>
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                {[
                  { id: 'SECURITY', label: '🛡 Sécurité' },
                  { id: 'MEDICAL', label: '🚑 Médical' },
                  { id: 'ACCIDENT', label: '🚗 Accident' },
                ].map((t) => (
                  <button
                    key={t.id}
                    onClick={() => setSelectedEmergencyType(t.id as SOSEmergencyType)}
                    className={`min-h-[40px] p-2 rounded-xl text-xs font-bold transition-all border cursor-pointer ${
                      selectedEmergencyType === t.id
                        ? 'border-[#D4AF37] bg-[#D4AF37]/20 light:bg-[#D4AF37]/25 text-white light:text-[#171513] font-black shadow-sm'
                        : 'border-white/10 light:border-[#E5E0D5] bg-black/30 light:bg-white text-gray-400 light:text-[#57524D] hover:text-white light:hover:text-[#171513]'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              <button
                onClick={startTriggerCountdown}
                className="w-full py-4 rounded-2xl bg-gradient-to-r from-red-600 via-rose-600 to-red-600 hover:from-red-500 hover:to-red-500 text-white font-black text-base shadow-xl shadow-red-600/30 flex items-center justify-center gap-2 transition-all active:scale-[0.98] group uppercase tracking-wider min-h-[52px] cursor-pointer"
              >
                <AlertOctagon className="w-6 h-6 animate-pulse group-hover:scale-110 transition-transform" />
                <span>DÉCLENCHER LE SOS INTELLIGENT</span>
              </button>
              <p className="text-[10px] text-gray-400 light:text-[#57524D] text-center italic">
                Déclenche la géolocalisation, l'alerte locale/serveur et prévient le cercle de confiance.
              </p>
            </div>
          )}
        </div>

        {/* 3. APPELS D'URGENCE (SERVICES DE SECOURS) */}
        <div className="space-y-2 mb-4">
          <p className="text-xs font-bold text-gray-300 light:text-[#57524D] uppercase tracking-wider font-mono flex items-center gap-1.5">
            <span>📞</span> SERVICES D'URGENCE (1-CLIC)
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {/* Sapeurs-Pompiers */}
            <div className="flex items-center justify-between p-3 rounded-2xl bg-[#141414] light:bg-[#F7F4EC] border border-orange-500/40 light:border-orange-300">
              <div className="flex items-center gap-2.5">
                <span className="text-xl">🚒</span>
                <div>
                  <h4 className="font-bold text-xs text-white light:text-[#171513]">Sapeurs-Pompiers</h4>
                  <p className="text-xs font-mono font-black text-orange-400 light:text-orange-700">180</p>
                </div>
              </div>
              <button
                onClick={() => triggerEmergencyCall('Sapeurs-Pompiers', emergencyNumbers.fire)}
                className="px-3.5 py-2 rounded-xl bg-orange-600 text-white font-extrabold text-xs hover:bg-orange-500 transition-all active:scale-95 min-h-[44px] flex items-center justify-center shadow cursor-pointer"
              >
                APPELER
              </button>
            </div>

            {/* SAMU */}
            <div className="flex items-center justify-between p-3 rounded-2xl bg-[#141414] light:bg-[#F7F4EC] border border-red-500/40 light:border-red-300">
              <div className="flex items-center gap-2.5">
                <span className="text-xl">🚑</span>
                <div>
                  <h4 className="font-bold text-xs text-white light:text-[#171513]">SAMU / Ambulance</h4>
                  <p className="text-xs font-mono font-black text-red-400 light:text-red-700">{emergencyNumbers.ambulance}</p>
                </div>
              </div>
              <button
                onClick={() => triggerEmergencyCall('SAMU', emergencyNumbers.ambulance)}
                className="px-3.5 py-2 rounded-xl bg-red-600 text-white font-extrabold text-xs hover:bg-red-500 transition-all active:scale-95 min-h-[44px] flex items-center justify-center shadow cursor-pointer"
              >
                APPELER
              </button>
            </div>

            {/* Police Secours */}
            <div className="flex items-center justify-between p-3 rounded-2xl bg-[#141414] light:bg-[#F7F4EC] border border-[#D4AF37]/40 light:border-[#D4AF37]/40">
              <div className="flex items-center gap-2.5">
                <span className="text-xl">👮</span>
                <div>
                  <h4 className="font-bold text-xs text-white light:text-[#171513]">Police Secours</h4>
                  <p className="text-xs font-mono font-black text-[#D4AF37] light:text-[#A98720]">{emergencyNumbers.police}</p>
                </div>
              </div>
              <button
                onClick={() => triggerEmergencyCall('Police Secours', emergencyNumbers.police)}
                className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#E6C65A] via-[#D4AF37] to-[#C59F2D] text-[#050505] font-black text-xs hover:brightness-105 transition-all active:scale-95 min-h-[44px] flex items-center justify-center shadow-sm cursor-pointer"
              >
                APPELER
              </button>
            </div>

            {/* Gendarmerie */}
            <div className="flex items-center justify-between p-3 rounded-2xl bg-[#141414] light:bg-[#F7F4EC] border border-blue-500/40 light:border-blue-300">
              <div className="flex items-center gap-2.5">
                <span className="text-xl">🛡️</span>
                <div>
                  <h4 className="font-bold text-xs text-white light:text-[#171513]">Gendarmerie Nationale</h4>
                  <p className="text-xs font-mono font-black text-blue-400 light:text-blue-700">145</p>
                </div>
              </div>
              <button
                onClick={() => triggerEmergencyCall('Gendarmerie', '145')}
                className="px-3.5 py-2 rounded-xl bg-blue-600 text-white font-extrabold text-xs hover:bg-blue-500 transition-all active:scale-95 min-h-[44px] flex items-center justify-center shadow cursor-pointer"
              >
                APPELER
              </button>
            </div>
          </div>
        </div>

        {/* 4. POSITION ET ÉTAT DU TÉLÉPHONE */}
        <div className="p-3.5 rounded-2xl bg-[#141414] light:bg-[#F7F4EC] border border-white/10 light:border-[#E5E0D5] mb-4 space-y-2">
          <div className="flex items-center justify-between text-[11px] font-mono text-gray-300 light:text-[#57524D] uppercase font-bold tracking-wider">
            <span className="flex items-center gap-1.5"><MapPin className="w-3.5 h-3.5 text-[#D4AF37] light:text-[#A98720]" /> MA POSITION & CAPTEURS</span>
            <button onClick={refreshStatus} disabled={isLoadingStatus} className="text-[#D4AF37] light:text-[#A98720] hover:underline flex items-center gap-1 cursor-pointer">
              <RefreshCw className={`w-3 h-3 ${isLoadingStatus ? 'animate-spin' : ''}`} />
              <span>Actualiser</span>
            </button>
          </div>

          <div className="p-2.5 rounded-xl bg-black/40 light:bg-white border border-white/10 light:border-[#E5E0D5] text-xs space-y-1 font-mono">
            <div className="flex justify-between items-center text-gray-300 light:text-[#57524D]">
              <span className="text-gray-400 light:text-[#857F76]">Adresse :</span>
              <span className="font-bold text-white light:text-[#171513] truncate max-w-[200px]">
                {positionResult?.addressName || selectedCity.name}
              </span>
            </div>
            <div className="flex justify-between items-center text-gray-300 light:text-[#57524D]">
              <span className="text-gray-400 light:text-[#857F76]">Précision GPS :</span>
              <span className="font-bold text-emerald-400 light:text-emerald-700">
                {positionResult?.locationAvailable ? `±${positionResult.accuracy}m` : 'Indisponible'}
              </span>
            </div>
            <div className="flex justify-between items-center text-gray-300 light:text-[#57524D]">
              <span className="text-gray-400 light:text-[#857F76]">Batterie :</span>
              <span className="font-bold text-white light:text-[#171513]">
                {deviceStatus?.batteryAvailable && deviceStatus.batteryLevel !== null ? `${deviceStatus.batteryLevel}%` : 'Indisponible'}
              </span>
            </div>
            <div className="flex justify-between items-center text-gray-300 light:text-[#57524D]">
              <span className="text-gray-400 light:text-[#857F76]">Réseau :</span>
              <span className={`font-bold ${deviceStatus?.networkStatus === 'online' ? 'text-emerald-400 light:text-emerald-700' : 'text-amber-400 light:text-amber-700'}`}>
                {deviceStatus?.networkStatus === 'online' ? 'En ligne (Cellulaire/Wi-Fi)' : 'Hors ligne'}
              </span>
            </div>
          </div>
        </div>

        {/* 5. CERCLE DE CONFIANCE */}
        <div className="p-4 rounded-2xl bg-[#141414] light:bg-[#F7F4EC] border border-white/10 light:border-[#E5E0D5] space-y-3 mb-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold text-[#D4AF37] light:text-[#A98720] uppercase tracking-wider flex items-center gap-1.5 font-serif">
              <Users className="w-4 h-4 text-[#D4AF37] light:text-[#A98720]" /> 🛡️ CERCLE DE CONFIANCE ({contacts.length})
            </p>
            <button
              onClick={() => setShowAddContact(!showAddContact)}
              className="flex items-center gap-1 text-xs text-[#D4AF37] light:text-[#A98720] font-bold hover:underline cursor-pointer"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>{showAddContact ? 'Fermer' : 'Ajouter un proche'}</span>
            </button>
          </div>

          {showAddContact && (
            <form onSubmit={handleAddContact} className="p-3 rounded-xl bg-black/50 light:bg-white border border-white/10 light:border-[#E5E0D5] space-y-2 text-xs animate-in fade-in">
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  placeholder="Nom (ex: Maman)"
                  value={newContactName}
                  onChange={(e) => setNewContactName(e.target.value)}
                  required
                  className="px-3 py-2 rounded-xl bg-[#0A0A0A] light:bg-[#F7F4EC] border border-white/10 light:border-[#E5E0D5] text-white light:text-[#171513] placeholder-gray-500 light:placeholder-[#857F76] focus:outline-none focus:border-[#D4AF37]"
                />
                <select
                  value={newContactRelation}
                  onChange={(e) => setNewContactRelation(e.target.value)}
                  className="px-3 py-2 rounded-xl bg-[#0A0A0A] light:bg-[#F7F4EC] border border-white/10 light:border-[#E5E0D5] text-white light:text-[#171513] focus:outline-none"
                >
                  <option value="Parent">Parent</option>
                  <option value="Conjoint(e)">Conjoint(e)</option>
                  <option value="Frère/Sœur">Frère/Sœur</option>
                  <option value="Ami(e)">Ami(e)</option>
                  <option value="Proche">Proche</option>
                </select>
              </div>
              <input
                type="tel"
                placeholder="Numéro (+225...)"
                value={newContactPhone}
                onChange={(e) => setNewContactPhone(e.target.value)}
                required
                className="w-full px-3 py-2 rounded-xl bg-[#0A0A0A] light:bg-[#F7F4EC] border border-white/10 light:border-[#E5E0D5] text-white light:text-[#171513] placeholder-gray-500 light:placeholder-[#857F76] focus:outline-none focus:border-[#D4AF37]"
              />
              <button
                type="submit"
                className="w-full py-2.5 min-h-[44px] rounded-xl bg-gradient-to-r from-[#E6C65A] via-[#D4AF37] to-[#C59F2D] text-[#050505] font-black text-xs hover:brightness-105 transition-all cursor-pointer"
              >
                Enregistrer
              </button>
            </form>
          )}

          {contacts.length === 0 ? (
            <p className="text-xs text-gray-400 light:text-[#57524D] italic text-center py-2">
              Aucun contact personnel configuré.
            </p>
          ) : (
            <div className="space-y-2 max-h-36 overflow-y-auto pr-1">
              {contacts.map((c) => (
                <div 
                  key={c.id} 
                  className="p-2.5 rounded-xl bg-black/40 light:bg-white border border-white/10 light:border-[#E5E0D5] flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <span className="font-bold text-white light:text-[#171513] block truncate">
                      {c.name} <span className="text-[10px] text-[#D4AF37] light:text-[#A98720] font-normal">({c.relation})</span>
                    </span>
                    <span className="text-[10px] text-gray-400 light:text-[#57524D] font-mono block truncate">{c.phone}</span>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <a
                      href={`sms:${c.phone}?body=${encodeURIComponent(structuredMessage)}`}
                      className="px-2.5 py-1.5 rounded-lg bg-blue-600/20 light:bg-blue-50 text-blue-400 light:text-blue-800 hover:bg-blue-600 hover:text-white transition-all font-bold text-[11px] flex items-center gap-1 min-h-[36px]"
                      title="Envoyer SMS"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      <span>SMS</span>
                    </a>
                    <a
                      href={`https://wa.me/${c.phone.replace(/[^0-9]/g, '')}?text=${encodeURIComponent(structuredMessage)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-2.5 py-1.5 rounded-lg bg-emerald-600/20 light:bg-emerald-50 text-emerald-400 light:text-emerald-800 hover:bg-emerald-600 hover:text-white transition-all font-bold text-[11px] flex items-center gap-1 min-h-[36px]"
                      title="WhatsApp"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>WhatsApp</span>
                    </a>
                    <button
                      onClick={() => handleRemoveContact(c.id)}
                      className="p-1.5 rounded-lg bg-white/5 light:bg-[#EFECE3] text-gray-400 light:text-[#57524D] hover:text-red-400 transition-all min-h-[36px] flex items-center justify-center cursor-pointer"
                      title="Supprimer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="grid grid-cols-2 gap-2 pt-2 border-t border-white/10 light:border-[#E5E0D5]">
            <button
              onClick={handleShareGps}
              disabled={isSharingLocation}
              className="flex items-center justify-center gap-1.5 p-2 rounded-xl bg-[#D4AF37]/15 light:bg-[#F7F4EC] border border-[#D4AF37]/40 text-[#D4AF37] light:text-[#A98720] hover:bg-[#D4AF37] hover:text-black font-bold text-xs transition-all active:scale-95 min-h-[42px] disabled:opacity-50 cursor-pointer"
            >
              {isSharingLocation ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              ) : copiedGps ? (
                <Check className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <MapPin className="w-3.5 h-3.5" />
              )}
              <span>{isSharingLocation ? 'Création...' : copiedGps ? 'Lien copié !' : 'Partager Position'}</span>
            </button>
            <a
              href={`https://wa.me/?text=${encodeURIComponent(structuredMessage)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-center gap-1.5 p-2 rounded-xl bg-emerald-600/20 light:bg-emerald-50 border border-emerald-500/40 light:border-emerald-300 text-emerald-400 light:text-emerald-800 hover:bg-emerald-600 hover:text-white font-bold text-xs transition-all active:scale-95 min-h-[42px]"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span>Diffusion WhatsApp</span>
            </a>
          </div>
        </div>

        {/* 6. SUIVI / FERMETURE */}
        <button
          onClick={onClose}
          className="w-full py-3 rounded-2xl bg-white/5 light:bg-[#F7F4EC] text-gray-300 light:text-[#171513] font-bold text-xs border border-white/10 light:border-[#E5E0D5] hover:bg-white/10 transition-colors shadow min-h-[44px] cursor-pointer"
        >
          Fermer le menu d'urgence
        </button>

      </div>
    </div>
  );
};
