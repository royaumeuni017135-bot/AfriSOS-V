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

  // Emergency phone numbers mapping per country
  const emergencyNumbers = {
    Abidjan: { ambulance: '185', police: '111 / 170', fire: '180' },
    Dakar: { ambulance: '15', police: '17', fire: '18' },
    Douala: { ambulance: '119', police: '117', fire: '118' },
    Kinshasa: { ambulance: '112', police: '112', fire: '118' },
    Yaoundé: { ambulance: '119', police: '117', fire: '118' },
    Lagos: { ambulance: '112', police: '112', fire: '767' }
  }[selectedCity.name] || { ambulance: '112', police: '112', fire: '112' };

  // Generate structured SOS message string
  const user = UserRepository.get();
  const currentLat = positionResult?.lat ?? selectedCity.lat;
  const currentLng = positionResult?.lng ?? selectedCity.lng;
  const accuracyStr = positionResult?.accuracy ? `±${positionResult.accuracy}m` : 'Approximatif';
  const mapsUrl = `https://maps.google.com/?q=${currentLat.toFixed(5)},${currentLng.toFixed(5)}`;
  
  const structuredMessage = `🚨 SOS AFRISOS - ALERTE D'URGENCE DE SÉCURITÉ 🚨

Utilisateur : ${user.name} (${user.email || 'Membre AfriSOS'})
Ville : ${selectedCity.name}
📍 Position : ${positionResult?.addressName || selectedCity.name}
Coordonnées GPS : ${currentLat.toFixed(5)}, ${currentLng.toFixed(5)} (Précision : ${accuracyStr})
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

  // Share GPS string
  const handleShareGps = () => {
    if (typeof navigator !== 'undefined' && navigator.share) {
      navigator.share({
        title: 'SOS AfriSOS - Urgence Immédiate',
        text: structuredMessage,
        url: mapsUrl
      }).catch(() => {});
    } else {
      navigator.clipboard.writeText(structuredMessage);
      setCopiedGps(true);
      setTimeout(() => setCopiedGps(false), 3000);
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
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/85 backdrop-blur-md p-0 sm:p-4 animate-in fade-in duration-200">
      <div 
        className="w-full max-w-lg bg-[#0C0D10] light:bg-white text-white light:text-gray-900 border border-red-500/40 rounded-t-3xl sm:rounded-3xl p-4 sm:p-5 shadow-2xl relative overflow-hidden max-h-[94vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Emergency Glow Accent */}
        <div className={`absolute top-0 left-0 right-0 h-1.5 transition-all ${
          activeSOS ? 'bg-red-600 animate-pulse' : 'bg-gradient-to-r from-red-600 via-[#D4AF37] to-red-600'
        }`} />

        {/* Header */}
        <div className="flex items-center justify-between border-b border-gray-800 light:border-gray-200 pb-3 mb-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-red-600/20 border border-red-500/40 text-red-500 shrink-0">
              <ShieldAlert className="w-5 h-5 animate-pulse" />
            </div>
            <div>
              <h2 className="text-base font-black tracking-wide text-white light:text-gray-900 flex items-center gap-2 font-serif">
                SOS <span className="text-[#D4AF37]">INTELLIGENT</span>
                <span className="text-[9px] px-2 py-0.5 rounded-full bg-red-600 text-white uppercase font-mono font-extrabold">
                  {activeSOS ? '🚨 EN COURS' : 'PRÊT'}
                </span>
              </h2>
              <p className="text-[11px] text-gray-400 light:text-gray-600">Assistance d'urgence instantanée à {selectedCity.name}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-full bg-gray-800/80 light:bg-gray-100 text-gray-400 light:text-gray-700 hover:text-white transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Notice Toast */}
        {noticeMessage && (
          <div className="mb-3 p-3 rounded-2xl bg-gray-900 border border-[#D4AF37]/50 text-[#D4AF37] text-xs font-semibold flex items-center justify-between gap-2 animate-in fade-in">
            <div className="flex items-center gap-2">
              <AlertOctagon className="w-4 h-4 shrink-0 text-[#D4AF37]" />
              <span>{noticeMessage}</span>
            </div>
            <button onClick={() => setNoticeMessage(null)} className="text-gray-400 hover:text-white">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* 1. STATE MACHINE & ACTIVE SOS PANEL */}
        {activeSOS ? (
          <div className="mb-4 p-4 rounded-2xl bg-gradient-to-b from-red-950/50 via-[#120808] to-[#0F0D0D] border border-red-500/60 space-y-3 shadow-lg">
            
            {/* Status Header */}
            <div className="flex items-center justify-between border-b border-red-900/50 pb-2">
              <div className="flex items-center gap-2">
                <span className="relative flex h-3 w-3">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-3 w-3 bg-red-500"></span>
                </span>
                <span className="text-xs font-black text-red-400 uppercase tracking-wider font-mono">
                  🚨 SOS ACTIF — EN MISSION
                </span>
              </div>
              <span className="text-[10px] font-mono font-bold text-gray-300 bg-black/60 px-2 py-0.5 rounded-lg border border-red-900/40">
                #{activeSOS.id.slice(-6)}
              </span>
            </div>

            {/* State Badges Row */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-[10px] font-mono">
              <div className={`p-1.5 rounded-xl text-center font-bold border ${
                activeSOS.status === 'ACTIVE' || activeSOS.status === 'RECEIVED' || activeSOS.status === 'TRANSMITTING'
                  ? 'bg-red-500/20 text-red-300 border-red-500/50'
                  : 'bg-gray-900 text-gray-500 border-gray-800'
              }`}>
                🔴 1. Déclenché
              </div>
              <div className={`p-1.5 rounded-xl text-center font-bold border ${
                activeSOS.status === 'TRANSMITTING' ? 'bg-amber-500/20 text-amber-300 border-amber-500/50 animate-pulse' :
                activeSOS.status === 'RECEIVED' ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50' :
                'bg-gray-900 text-gray-500 border-gray-800'
              }`}>
                📡 2. Transmission
              </div>
              <div className={`p-1.5 rounded-xl text-center font-bold border ${
                activeSOS.status === 'RECEIVED' ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50' :
                activeSOS.status === 'QUEUED_OFFLINE' ? 'bg-orange-500/20 text-orange-300 border-orange-500/50' :
                'bg-gray-900 text-gray-500 border-gray-800'
              }`}>
                {activeSOS.status === 'QUEUED_OFFLINE' ? '📴 File Locale' : '🟢 3. Serveur OK'}
              </div>
              <div className="p-1.5 rounded-xl text-center font-bold bg-gray-900 text-gray-400 border border-gray-800">
                ⌛ En attente
              </div>
            </div>

            {/* Live Data Summary Card */}
            <div className="p-3 rounded-xl bg-black/60 border border-red-900/40 text-xs space-y-1.5 font-mono text-gray-200">
              <div className="flex items-center justify-between text-gray-300">
                <span className="flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-red-400" />
                  <span>{activeSOS.location?.addressName || activeSOS.city}</span>
                </span>
                <span className="text-[10px] text-gray-400">
                  {activeSOS.location?.accuracy ? `Précision ±${activeSOS.location.accuracy}m` : 'Ville'}
                </span>
              </div>

              <div className="flex items-center justify-between text-[11px] pt-1 border-t border-gray-800 text-gray-400">
                <span className="flex items-center gap-1">
                  <Clock className="w-3 h-3 text-[#D4AF37]" />
                  <span>{new Date(activeSOS.timestamp).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</span>
                </span>
                <span className="flex items-center gap-1">
                  {activeSOS.networkStatus === 'online' ? <Wifi className="w-3 h-3 text-emerald-400" /> : <WifiOff className="w-3 h-3 text-amber-400" />}
                  <span>{activeSOS.networkStatus === 'online' ? 'Ligne active' : 'Mode Hors Ligne'}</span>
                </span>
                <span className="flex items-center gap-1">
                  <Battery className="w-3 h-3 text-emerald-400" />
                  <span>{activeSOS.batteryAvailable && activeSOS.batteryLevel !== null ? `${activeSOS.batteryLevel}%` : 'Indisponible'}</span>
                </span>
              </div>
            </div>

            {/* Action buttons on active SOS */}
            <div className="flex gap-2">
              {onViewOnMap && activeSOS.location && (
                <button
                  onClick={() => {
                    onViewOnMap(activeSOS.location!.lat, activeSOS.location!.lng);
                    onClose();
                  }}
                  className="flex-1 py-2.5 px-3 rounded-xl bg-gray-800 hover:bg-gray-700 text-white font-bold text-xs flex items-center justify-center gap-1.5 border border-gray-700 transition-all"
                >
                  <Navigation className="w-3.5 h-3.5 text-[#D4AF37]" />
                  <span>Voir sur la Carte</span>
                </button>
              )}

              <button
                onClick={handleResolveSOS}
                className="flex-1 py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-xs flex items-center justify-center gap-1.5 shadow transition-all active:scale-95"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Clôturer (Je suis en sécurité)</span>
              </button>
            </div>

          </div>
        ) : (
          /* TRIGGER SOS CONTROL (WHEN NO ACTIVE SOS) */
          <div className="mb-4 space-y-3">
            
            {/* Anti-Accidental Countdown Overlay */}
            {isCountingDown ? (
              <div className="p-5 rounded-2xl bg-gradient-to-br from-red-950 via-red-900 to-black border-2 border-red-500 text-center space-y-4 shadow-2xl animate-in zoom-in-95">
                <div className="space-y-1">
                  <span className="text-xs uppercase font-extrabold tracking-widest text-red-300 font-mono">
                    ⚠️ DÉCLENCHEMENT D'URGENCE DANS...
                  </span>
                  <div className="text-5xl font-black text-white font-mono animate-bounce my-2">
                    {countdown} s
                  </div>
                  <p className="text-xs text-gray-300">
                    Préparation de la localisation GPS, du statut de batterie et de la diffusion.
                  </p>
                </div>

                {/* Cancel Immediate Button */}
                <button
                  onClick={cancelCountdown}
                  className="w-full py-3 rounded-2xl bg-white text-black hover:bg-gray-200 font-black text-sm shadow-xl active:scale-95 transition-all uppercase tracking-wider"
                >
                  🛑 ANNULER L'ALERTE IMMÉDIATEMENT
                </button>
              </div>
            ) : (
              /* Big SOS Trigger Button */
              <div className="p-4 rounded-2xl bg-[#121215] light:bg-gray-50 border border-gray-800 light:border-gray-200 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold uppercase tracking-wider text-gray-300 light:text-gray-700 font-serif">
                    Type d'Urgence
                  </span>
                  <button
                    onClick={refreshStatus}
                    disabled={isLoadingStatus}
                    className="flex items-center gap-1 text-[10px] font-mono text-[#D4AF37] hover:underline"
                  >
                    <RefreshCw className={`w-3 h-3 ${isLoadingStatus ? 'animate-spin' : ''}`} />
                    <span>Actualiser Capteurs</span>
                  </button>
                </div>

                {/* Emergency Type Selector */}
                <div className="grid grid-cols-3 gap-1.5">
                  {[
                    { id: 'SECURITY', label: '🛡 Sécurité', color: 'border-red-500/50 bg-red-950/30 text-red-300' },
                    { id: 'MEDICAL', label: '🚑 Médical', color: 'border-rose-500/50 bg-rose-950/30 text-rose-300' },
                    { id: 'ACCIDENT', label: '🚗 Accident', color: 'border-amber-500/50 bg-amber-950/30 text-amber-300' },
                  ].map((t) => (
                    <button
                      key={t.id}
                      onClick={() => setSelectedEmergencyType(t.id as SOSEmergencyType)}
                      className={`p-2 rounded-xl text-xs font-bold transition-all border ${
                        selectedEmergencyType === t.id
                          ? 'border-[#D4AF37] bg-[#D4AF37]/20 text-white font-extrabold scale-105 shadow'
                          : 'border-gray-800 bg-gray-900/60 text-gray-400 hover:text-white'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>

                {/* Main Action Trigger */}
                <button
                  onClick={startTriggerCountdown}
                  className="w-full py-4 rounded-2xl bg-gradient-to-r from-red-600 via-rose-600 to-red-600 hover:from-red-500 hover:to-red-500 text-white font-black text-base shadow-xl shadow-red-600/30 flex items-center justify-center gap-2 transition-all active:scale-95 group uppercase tracking-wider"
                >
                  <AlertOctagon className="w-6 h-6 animate-pulse group-hover:scale-110 transition-transform" />
                  <span>DÉCLENCHER LE SOS INTELLIGENT</span>
                </button>
                <p className="text-[10px] text-gray-400 text-center italic">
                  Protégé par un compte à rebours anti-déclenchement accidentel (3 sec).
                </p>
              </div>
            )}

          </div>
        )}

        {/* 2. LIVE SENSOR / ENVIRONMENT MONITORING */}
        <div className="p-3.5 rounded-2xl bg-[#121215] light:bg-gray-50 border border-gray-800 light:border-gray-200 mb-4 space-y-2">
          <div className="flex items-center justify-between text-[11px] font-mono text-gray-400 light:text-gray-600 uppercase font-bold tracking-wider">
            <span>État des Capteurs Appareil</span>
            <span className="text-[#D4AF37]">PWA & Android</span>
          </div>

          <div className="grid grid-cols-3 gap-2 text-xs font-mono">
            {/* GPS Status */}
            <div className="p-2 rounded-xl bg-black/40 light:bg-white border border-gray-800/80 light:border-gray-200 space-y-0.5">
              <span className="text-[10px] text-gray-400 block">Position GPS</span>
              <span className="font-bold text-white light:text-gray-900 block truncate text-[11px]">
                {positionResult?.locationAvailable ? `±${positionResult.accuracy}m` : 'Approximative'}
              </span>
            </div>

            {/* Battery Status */}
            <div className="p-2 rounded-xl bg-black/40 light:bg-white border border-gray-800/80 light:border-gray-200 space-y-0.5">
              <span className="text-[10px] text-gray-400 block">Batterie</span>
              <span className="font-bold text-white light:text-gray-900 block truncate text-[11px]">
                {deviceStatus?.batteryAvailable && deviceStatus.batteryLevel !== null
                  ? `${deviceStatus.batteryLevel}% ${deviceStatus.batteryCharging ? '⚡' : ''}`
                  : 'Indisponible'}
              </span>
            </div>

            {/* Network Status */}
            <div className="p-2 rounded-xl bg-black/40 light:bg-white border border-gray-800/80 light:border-gray-200 space-y-0.5">
              <span className="text-[10px] text-gray-400 block">Réseau</span>
              <span className={`font-bold block truncate text-[11px] ${
                deviceStatus?.networkStatus === 'online' ? 'text-emerald-400' : 'text-amber-400'
              }`}>
                {deviceStatus?.networkStatus === 'online' ? '📡 En Ligne' : '📴 Hors Ligne'}
              </span>
            </div>
          </div>
        </div>

        {/* 3. EMERGENCY SERVICES CALL GRID */}
        <div className="space-y-2 mb-4">
          <p className="text-xs font-bold text-gray-400 uppercase tracking-wider font-mono">Appel Direct Services de Secours</p>
          
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {/* Ambulance */}
            <button
              onClick={() => triggerEmergencyCall('SAMU / Ambulance', emergencyNumbers.ambulance)}
              className="flex items-center justify-between p-3 rounded-2xl bg-red-950/40 border border-red-800/50 hover:border-red-500 transition-all active:scale-95 text-left"
            >
              <div className="flex items-center gap-2">
                <span className="text-lg">🚑</span>
                <div>
                  <h4 className="font-bold text-xs text-white">SAMU</h4>
                  <p className="text-[10px] text-gray-400">{emergencyNumbers.ambulance}</p>
                </div>
              </div>
              <PhoneCall className="w-3.5 h-3.5 text-red-400 shrink-0" />
            </button>

            {/* Police */}
            <button
              onClick={() => triggerEmergencyCall('Police Secours', emergencyNumbers.police)}
              className="flex items-center justify-between p-3 rounded-2xl bg-[#121215] border border-[#D4AF37]/40 hover:border-[#D4AF37] transition-all active:scale-95 text-left"
            >
              <div className="flex items-center gap-2">
                <span className="text-lg">🚓</span>
                <div>
                  <h4 className="font-bold text-xs text-white">Police</h4>
                  <p className="text-[10px] text-gray-400">{emergencyNumbers.police}</p>
                </div>
              </div>
              <PhoneCall className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
            </button>

            {/* Pompiers */}
            <button
              onClick={() => triggerEmergencyCall('Sapeurs Pompiers', emergencyNumbers.fire)}
              className="flex items-center justify-between p-3 rounded-2xl bg-orange-950/40 border border-orange-800/50 hover:border-orange-500 transition-all active:scale-95 text-left"
            >
              <div className="flex items-center gap-2">
                <span className="text-lg">🚒</span>
                <div>
                  <h4 className="font-bold text-xs text-white">Pompiers</h4>
                  <p className="text-[10px] text-gray-400">{emergencyNumbers.fire}</p>
                </div>
              </div>
              <PhoneCall className="w-3.5 h-3.5 text-orange-400 shrink-0" />
            </button>
          </div>
        </div>

        {/* 4. CERCLE DE CONFIANCE & EMERGENCY CONTACTS */}
        <div className="p-4 rounded-2xl bg-[#121215] light:bg-gray-50 border border-gray-800 light:border-gray-200 space-y-3 mb-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold text-[#D4AF37] uppercase tracking-wider flex items-center gap-1.5 font-serif">
              <Users className="w-4 h-4 text-[#D4AF37]" /> Cercle de Confiance ({contacts.length})
            </p>
            <button
              onClick={() => setShowAddContact(!showAddContact)}
              className="flex items-center gap-1 text-xs text-[#D4AF37] font-bold hover:underline"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>{showAddContact ? 'Fermer' : 'Ajouter'}</span>
            </button>
          </div>

          {/* Add Contact Form Drawer */}
          {showAddContact && (
            <form onSubmit={handleAddContact} className="p-3 rounded-xl bg-black/60 border border-gray-700 space-y-2 text-xs animate-in fade-in">
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  placeholder="Nom du proche (ex: Maman)"
                  value={newContactName}
                  onChange={(e) => setNewContactName(e.target.value)}
                  required
                  className="px-3 py-2 rounded-xl bg-gray-900 border border-gray-700 text-white placeholder-gray-500 focus:outline-none focus:border-[#D4AF37]"
                />
                <select
                  value={newContactRelation}
                  onChange={(e) => setNewContactRelation(e.target.value)}
                  className="px-3 py-2 rounded-xl bg-gray-900 border border-gray-700 text-white focus:outline-none"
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
                placeholder="Numéro de téléphone (+225...)"
                value={newContactPhone}
                onChange={(e) => setNewContactPhone(e.target.value)}
                required
                className="w-full px-3 py-2 rounded-xl bg-gray-900 border border-gray-700 text-white placeholder-gray-500 focus:outline-none focus:border-[#D4AF37]"
              />

              <button
                type="submit"
                className="w-full py-2 rounded-xl bg-[#D4AF37] text-black font-extrabold hover:bg-[#E6C75A] transition-all"
              >
                Enregistrer le contact de confiance
              </button>
            </form>
          )}

          {/* Contacts List */}
          {contacts.length === 0 ? (
            <p className="text-xs text-gray-400 italic text-center py-2">
              Aucun contact d'urgence configuré. Ajoutez vos proches pour un partage rapide.
            </p>
          ) : (
            <div className="space-y-2 max-h-36 overflow-y-auto pr-1">
              {contacts.map((c) => (
                <div 
                  key={c.id} 
                  className="p-2.5 rounded-xl bg-black/40 light:bg-white border border-gray-800/80 light:border-gray-200 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <span className="font-bold text-white light:text-gray-900 block truncate">
                      {c.name} <span className="text-[10px] text-[#D4AF37] font-normal">({c.relation})</span>
                    </span>
                    <span className="text-[10px] text-gray-400 font-mono block truncate">{c.phone}</span>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {/* Quick SMS button */}
                    <a
                      href={`sms:${c.phone}?body=${encodeURIComponent(structuredMessage)}`}
                      className="p-1.5 rounded-lg bg-blue-600/20 text-blue-400 hover:bg-blue-600 hover:text-white transition-all"
                      title="Envoyer SMS"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                    </a>

                    {/* Quick WhatsApp button */}
                    <a
                      href={`https://wa.me/${c.phone.replace(/[^0-9]/g, '')}?text=${encodeURIComponent(structuredMessage)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-1.5 rounded-lg bg-emerald-600/20 text-emerald-400 hover:bg-emerald-600 hover:text-white transition-all"
                      title="Partager par WhatsApp"
                    >
                      <Send className="w-3.5 h-3.5" />
                    </a>

                    {/* Delete button */}
                    <button
                      onClick={() => handleRemoveContact(c.id)}
                      className="p-1.5 rounded-lg bg-gray-800 text-gray-400 hover:text-red-400 transition-all"
                      title="Supprimer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Share All Button */}
          <div className="grid grid-cols-2 gap-2 pt-2 border-t border-gray-800/80">
            <button
              onClick={handleShareGps}
              className="flex items-center justify-center gap-1.5 p-2.5 rounded-xl bg-[#D4AF37]/15 border border-[#D4AF37]/40 text-[#D4AF37] hover:bg-[#D4AF37] hover:text-black font-bold text-xs transition-all active:scale-95"
            >
              {copiedGps ? <Check className="w-3.5 h-3.5 text-green-400" /> : <MapPin className="w-3.5 h-3.5" />}
              <span>{copiedGps ? 'Copié !' : 'Partager Position'}</span>
            </button>

            <a
              href={`https://wa.me/?text=${encodeURIComponent(structuredMessage)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-center gap-1.5 p-2.5 rounded-xl bg-emerald-600/20 border border-emerald-500/40 text-emerald-400 hover:bg-emerald-600 hover:text-white font-bold text-xs transition-all active:scale-95"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span>Diffusion WhatsApp</span>
            </a>
          </div>
        </div>

        {/* Close Modal Footer Button */}
        <button
          onClick={onClose}
          className="w-full py-2.5 rounded-xl bg-gray-800/80 text-gray-300 font-medium text-xs hover:bg-gray-700 transition-colors"
        >
          Fermer le menu d'urgence
        </button>

      </div>
    </div>
  );
};
