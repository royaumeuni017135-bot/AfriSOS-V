import React, { useState, useEffect, useRef } from 'react';
import SosSendModeSettings from './SosSendModeSettings';
import { getSosSendMode, sendAutoSmsToContact, type SosSendMode } from '../services/SosSendModeService';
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
  Navigation,
  Flame,
  ShieldCheck
} from 'lucide-react';
import { CityPreset, SOSAlertData, EmergencyContact, SOSEmergencyType, SOSStatus } from '../types';
import { LocationService, PositionResult } from '../services/LocationService';
import { DeviceStatusService, DeviceStatus } from '../services/DeviceStatusService';
import { SOSRepository } from '../repositories/SOSRepository';
import { EmergencyContactRepository } from '../repositories/EmergencyContactRepository';
import { UserRepository } from '../repositories/UserRepository';
import { auth, db } from '../config/firebase';
import { collection, onSnapshot } from 'firebase/firestore';
import { ShareLocationService } from '../services/ShareLocationService';
import { TerritoryEmergencyResolver, ResolvedEmergencyResult } from '../services/TerritoryEmergencyResolver';
import { NotificationService } from '../services/NotificationService';
import { useSubFeature } from '../context/ModuleRegistryContext';
import { useAuth } from '../context/AuthContext';
import { useSupremeFounderClaim } from '../config/founder';

export const SOS_NO_AUTO_SMS_MESSAGE =
  "Alerte enregistrée. Aucun SMS automatique n'a été envoyé. Prévenez vos proches avec les boutons ci-dessous et appelez les secours (180, 185, 170)";

export function formatSosSentSmsMessage(count: number): string {
  return `Alerte enregistrée. SMS envoyés à ${count} contact(s)`;
}

const SOS_NOTIFY_TIMEOUT_MS = 5000;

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
  // Sub-feature state hooks
  const triggerSub = useSubFeature('sos_trigger');
  const broadcastSub = useSubFeature('sos_broadcast');
  const isFounder = useSupremeFounderClaim();

  // SOS State
  const [activeSOS, setActiveSOS] = useState<SOSAlertData | null>(null);
  const [contacts, setContacts] = useState<EmergencyContact[]>([]);
  const [selectedEmergencyType, setSelectedEmergencyType] = useState<SOSEmergencyType>('SECURITY');
  
  // Anti-accidental trigger countdown & anti-double tap
  const [isCountingDown, setIsCountingDown] = useState(false);
  const [isTriggering, setIsTriggering] = useState(false);
  const [isResolving, setIsResolving] = useState(false);
  const [countdown, setCountdown] = useState(3);
  const countdownTimerRef = useRef<any>(null);
  const executeTriggerRef = useRef<() => void>(() => {});

  // Live Position & Device Status
  const [positionResult, setPositionResult] = useState<PositionResult | null>(null);
  const [deviceStatus, setDeviceStatus] = useState<DeviceStatus | null>(null);
  const [isLoadingStatus, setIsLoadingStatus] = useState(false);

  // Emergency Contacts Manager Modal state
  const [showAddContact, setShowAddContact] = useState(false);
  const [newContactName, setNewContactName] = useState('');
  const [newContactRelation, setNewContactRelation] = useState('Proche');
  const [newContactPhone, setNewContactPhone] = useState('');
  const [newContactWhatsapp, setNewContactWhatsapp] = useState(true);
  const [autoContactIndex, setAutoContactIndex] = useState<number | null>(null);
  const [invitingContactId, setInvitingContactId] = useState<string | null>(null);
  const [inviteLinks, setInviteLinks] = useState<Record<string, string>>({});
  const [copiedInviteId, setCopiedInviteId] = useState<string | null>(null);

  // Notifications & Feedback Toast
  const [noticeMessage, setNoticeMessage] = useState<string | null>(null);
  const [copiedGps, setCopiedGps] = useState(false);
  const [isSharingLocation, setIsSharingLocation] = useState(false);
  const [activeShareId, setActiveShareId] = useState<string | null>(null);
  const [contactNotifications, setContactNotifications] = useState<Record<string, 'livré' | 'échec'>>({});
  // Message honnête quand aucun SMS n'a pu partir (mode test, solde, plafond…) : jamais « envoyé » à tort
  const [smsNotice, setSmsNotice] = useState<string | null>(null);
  const [sosSendMode, setSosSendModeState] = useState<SosSendMode>(() => getSosSendMode());

  // Drill mode (Mode Exercice à blanc : 0 écriture, 0 envoi)
  const isDrillCountdownRef = useRef(false);
  const [isDrillMode, setIsDrillMode] = useState(false);
  const [drillReport, setDrillReport] = useState<{
    gpsAvailable: boolean;
    gpsText: string;
    batteryText: string;
    contactsCount: number;
    messagePreview: string;
  } | null>(null);

  // Official Emergency Services resolved per territory
  const [resolvedServices, setResolvedServices] = useState<{
    pompiers: ResolvedEmergencyResult;
    samu: ResolvedEmergencyResult;
    police: ResolvedEmergencyResult;
    gendarmerie: ResolvedEmergencyResult;
  } | null>(null);

  // Load active SOS, contacts, services resolution and initial device/position data on open
  useEffect(() => {
    if (!isOpen) return;

    // Load active SOS if exists
    const currentActive = SOSRepository.getActiveSOS();
    setActiveSOS(currentActive);

    // Load contacts from local storage immediately (offline-first) and sync with cloud
    setContacts(EmergencyContactRepository.getAll());
    EmergencyContactRepository.syncWithServer()
      .then((merged) => {
        setContacts(merged);
      })
      .catch(() => {});

    // Resolve official verified emergency numbers for current territory
    const territoryKey = selectedCity.id || selectedCity.name.toLowerCase();
    setResolvedServices({
      pompiers: TerritoryEmergencyResolver.resolve(territoryKey, 'POMPIERS'),
      samu: TerritoryEmergencyResolver.resolve(territoryKey, 'SAMU'),
      police: TerritoryEmergencyResolver.resolve(territoryKey, 'POLICE'),
      gendarmerie: TerritoryEmergencyResolver.resolve(territoryKey, 'GENDARMERIE')
    });

    // Fetch initial device & location status
    refreshStatus();
  }, [isOpen, selectedCity]);

  // Synchronize pending local contact changes and pending SOS notifications when network comes back online
  useEffect(() => {
    const handleOnlineSync = () => {
      EmergencyContactRepository.syncWithServer()
        .then((merged) => {
          setContacts(merged);
        })
        .catch(() => {});

      const active = SOSRepository.getActiveSOS();
      if (active && active.status !== 'RESOLVED' && active.status !== 'CANCELLED') {
        const createdAtMs = active.createdAt
          ? new Date(active.createdAt).getTime()
          : active.timestamp
            ? new Date(active.timestamp).getTime()
            : 0;
        const ageMs = Date.now() - createdAtMs;
        if (ageMs > 30 * 60 * 1000) {
          setNoticeMessage("Réseau revenu : prévenez vos proches manuellement");
        }
      }
    };

    const handleSosContactsNotified = (e: any) => {
      const detail = e?.detail;
      if (!detail) return;
      if (detail.expired) {
        setNoticeMessage("Réseau revenu : prévenez vos proches manuellement");
      } else if (detail.message) {
        setNoticeMessage(detail.message);
      }
      if (detail.results && Array.isArray(detail.results)) {
        const initialStatuses: Record<string, 'livré' | 'échec'> = {};
        for (const r of detail.results) {
          if (!r || typeof r !== 'object') continue;
          const cid = r.contactId || r.id;
          const st = String(r.status || '').toLowerCase().trim();
          const isSuccess =
            r.ok === true ||
            r.success === true ||
            st === 'envoyé' ||
            st === 'envoye' ||
            st === 'sent' ||
            st === 'livré' ||
            st === 'livre' ||
            st === 'delivered';
          if (cid) {
            initialStatuses[cid] = isSuccess ? 'livré' : 'échec';
          }
        }
        if (Object.keys(initialStatuses).length > 0) {
          setContactNotifications((prev) => ({ ...prev, ...initialStatuses }));
        }
      }
      const refreshedActive = SOSRepository.getActiveSOS();
      if (refreshedActive) {
        setActiveSOS({ ...refreshedActive });
      }
    };

    window.addEventListener('online', handleOnlineSync);
    window.addEventListener('afrisos:sos-contacts-notified', handleSosContactsNotified as EventListener);
    return () => {
      window.removeEventListener('online', handleOnlineSync);
      window.removeEventListener('afrisos:sos-contacts-notified', handleSosContactsNotified as EventListener);
    };
  }, []);

  useEffect(() => {
    if (isOpen) return;
    if (countdownTimerRef.current) {
      clearInterval(countdownTimerRef.current);
      countdownTimerRef.current = null;
    }
    isDrillCountdownRef.current = false;
    setIsCountingDown(false);
    setCountdown(3);
    setIsDrillMode(false);
  }, [isOpen]);

  // Clean timer on unmount
  useEffect(() => {
    return () => {
      if (countdownTimerRef.current) clearInterval(countdownTimerRef.current);
    };
  }, []);

  // Listen to sosAlerts/{id}/notifications subcollection for live delivery status (livré / échec)
  useEffect(() => {
    if (!activeSOS?.id || !db) return;
    try {
      const notifColRef = collection(db, 'sosAlerts', activeSOS.id, 'notifications');
      const unsub = onSnapshot(
        notifColRef,
        (snapshot) => {
          const nextStatuses: Record<string, 'livré' | 'échec'> = {};
          snapshot.forEach((docSnap) => {
            const data = docSnap.data() || {};
            const key = data.contactId || docSnap.id;
            const rawStatus = String(data.status || '').toLowerCase().trim();
            nextStatuses[key] =
              rawStatus === 'livré' ||
              rawStatus === 'livre' ||
              rawStatus === 'delivered' ||
              rawStatus === 'envoyé' ||
              rawStatus === 'envoye' ||
              rawStatus === 'sent'
                ? 'livré'
                : 'échec';
          });
          setContactNotifications((prev) => ({ ...prev, ...nextStatuses }));
        },
        (err) => {
          console.warn('[SOSModal] notifications listener warning:', err);
        }
      );
      return () => {
        if (typeof unsub === 'function') unsub();
      };
    } catch (err) {
      console.warn('[SOSModal] notifications listener setup warning:', err);
    }
  }, [activeSOS?.id]);

  const refreshStatus = async () => {
    setIsLoadingStatus(true);
    try {
      const [pos, dev] = await Promise.all([
        LocationService.getCurrentPosition(),
        DeviceStatusService.getDeviceStatus()
      ]);
      setPositionResult(pos);
      setDeviceStatus(dev);
      if (
        pos &&
        pos.locationAvailable &&
        typeof pos.lat === 'number' &&
        typeof pos.lng === 'number' &&
        Number.isFinite(pos.lat) &&
        Number.isFinite(pos.lng) &&
        !(pos.lat === 0 && pos.lng === 0)
      ) {
        EmergencyContactRepository.saveLastKnownPosition({
          lat: pos.lat,
          lng: pos.lng,
          city: selectedCity.name,
          addressName: pos.addressName
        });
      }
    } catch (e) {
      console.warn('[SOSModal] Refresh status warning:', e);
    } finally {
      setIsLoadingStatus(false);
    }
  };

  // Real GPS check
  const hasRealGps = Boolean(
    positionResult &&
    positionResult.locationAvailable &&
    typeof positionResult.lat === 'number' &&
    typeof positionResult.lng === 'number' &&
    Number.isFinite(positionResult.lat) &&
    Number.isFinite(positionResult.lng) &&
    !(positionResult.lat === 0 && positionResult.lng === 0)
  );

  const lastKnownPosition = !hasRealGps ? EmergencyContactRepository.getLastKnownPosition() : null;
  const fallbackPositionText = hasRealGps
    ? (positionResult?.addressName || 'Position GPS en direct')
    : lastKnownPosition
      ? `Dernier lieu connu : ${lastKnownPosition.addressName || lastKnownPosition.city || `${lastKnownPosition.lat.toFixed(5)}, ${lastKnownPosition.lng.toFixed(5)}`} (https://maps.google.com/?q=${lastKnownPosition.lat.toFixed(5)},${lastKnownPosition.lng.toFixed(5)})`
      : 'Position GPS indisponible';

  const accuracyStr = hasRealGps && positionResult?.accuracy ? `±${positionResult.accuracy}m` : 'Indisponible';
  const mapsUrl = hasRealGps && positionResult 
    ? `https://maps.google.com/?q=${positionResult.lat.toFixed(5)},${positionResult.lng.toFixed(5)}` 
    : lastKnownPosition
      ? `https://maps.google.com/?q=${lastKnownPosition.lat.toFixed(5)},${lastKnownPosition.lng.toFixed(5)}`
      : 'Position GPS indisponible (Activer la géolocalisation)';
  
  const user = UserRepository.get() || {
    id: auth?.currentUser?.uid || 'guest_user',
    name: 'Citoyen Invité',
    email: auth?.currentUser?.email || 'guest_at_afrisos.online',
    role: 'CITIZEN',
    level: 1,
    avatar: ''
  };

  // Prénom uniquement pour la confidentialité des partages publics
  const firstNameOnly = (auth?.currentUser?.displayName || user.name || 'Citoyen').trim().split(/\s+/)[0];

  // Crée ou met à jour le partage souverain /s/<shareId> STRICTEMENT si un SOS est actif
  useEffect(() => {
    if (!isOpen || !activeSOS || !hasRealGps || !positionResult) return;
    const currentUid = auth?.currentUser?.uid || user.id;
    if (!activeShareId) {
      ShareLocationService.createShare(
        positionResult,
        currentUid,
        firstNameOnly,
        60
      )
        .then((shared) => {
          setActiveShareId(shared.shareId);
        })
        .catch(() => {});
    } else {
      ShareLocationService.updatePosition(activeShareId, positionResult).catch(() => {});
    }
  }, [isOpen, Boolean(activeSOS), hasRealGps, positionResult?.lat, positionResult?.lng]);

  if (!isOpen) return null;

  const sovereignShareUrl = activeShareId
    ? ShareLocationService.getFullShareUrl(activeShareId)
    : 'https://afrisos.online';

  const structuredMessage = `🚨 SOS AFRISOS - ALERTE D'URGENCE DE SÉCURITÉ 🚨

Prénom : ${firstNameOnly}
Ville/Territoire : ${selectedCity.name}
📍 Position : ${fallbackPositionText}
${activeShareId ? `Suivi en direct : ${sovereignShareUrl}` : `Portail : https://afrisos.online`}

🕒 Heure : ${new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
🔋 Batterie : ${deviceStatus?.batteryAvailable && deviceStatus.batteryLevel !== null ? `${deviceStatus.batteryLevel}%` : '—'}
📡 Connexion : ${deviceStatus?.networkStatus === 'online' ? 'Connecté 📡' : 'Hors Ligne 📴'}

Ceci est un message d'urgence généré via l'application AfriSOS. Merci d'intervenir ou de contacter les secours.`;

  // Start anti-accidental countdown
  const startTriggerCountdown = () => {
    if (isTriggering || isCountingDown || activeSOS) return;

    if (!triggerSub.active) {
      setNoticeMessage("Le déclenchement SOS numérique est temporairement désactivé par la plateforme. Utilisez directement les numéros d'urgence ci-dessous.");
      setTimeout(() => setNoticeMessage(null), 5000);
      return;
    }

    isDrillCountdownRef.current = false;
    setIsDrillMode(false);
    setDrillReport(null);
    setIsCountingDown(true);
    setCountdown(3);

    if (countdownTimerRef.current) clearInterval(countdownTimerRef.current);

    let current = 3;
    countdownTimerRef.current = setInterval(() => {
      current -= 1;
      setCountdown(current);
      if (current <= 0) {
        clearInterval(countdownTimerRef.current);
        countdownTimerRef.current = null;
        setIsCountingDown(false);
        executeTriggerRef.current();
      }
    }, 1000);
  };

  // Start 3-second countdown for Drill Mode (Mode Exercice à blanc)
  const startDrillCountdown = () => {
    if (!isFounder || isTriggering || isCountingDown || activeSOS) return;

    isDrillCountdownRef.current = true;
    setIsDrillMode(true);
    setDrillReport(null);
    setNoticeMessage(null);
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
        executeDrillSOS();
      }
    }, 1000);
  };

  const cancelCountdown = () => {
    if (countdownTimerRef.current) clearInterval(countdownTimerRef.current);
    setIsCountingDown(false);
    setCountdown(3);
    isDrillCountdownRef.current = false;
    setIsDrillMode(false);
    setNoticeMessage("Déclenchement du SOS annulé.");
    setTimeout(() => setNoticeMessage(null), 3000);
  };

  // Execute Drill Mode SOS: checks GPS, battery, contacts, previews message, ZERO writes and ZERO sends
  const executeDrillSOS = async () => {
    setIsLoadingStatus(true);
    try {
      const pos = positionResult || await LocationService.getCurrentPosition();
      const dev = deviceStatus || await DeviceStatusService.getDeviceStatus();
      setPositionResult(pos);
      setDeviceStatus(dev);

      const gpsOk = Boolean(
        pos &&
        pos.locationAvailable &&
        typeof pos.lat === 'number' &&
        typeof pos.lng === 'number' &&
        !(pos.lat === 0 && pos.lng === 0)
      );

      const gpsText = gpsOk && pos
        ? `GPS réel actif (±${pos.accuracy ?? 0}m) — ${pos.lat.toFixed(4)}, ${pos.lng.toFixed(4)}`
        : 'Position GPS indisponible';

      const batteryText =
        dev?.batteryAvailable && dev.batteryLevel !== null
          ? `${dev.batteryLevel}%`
          : '—';

      const previewMsg = `🚨 SOS AFRISOS - ALERTE D'URGENCE DE SÉCURITÉ 🚨

Prénom : ${firstNameOnly}
Ville/Territoire : ${selectedCity.name}
📍 Position : ${gpsOk ? (pos?.addressName || 'Position GPS en direct') : 'Position GPS indisponible'}
Portail : https://afrisos.online

🕒 Heure : ${new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
🔋 Batterie : ${dev?.batteryAvailable && dev.batteryLevel !== null ? `${dev.batteryLevel}%` : '—'}
📡 Connexion : ${dev?.networkStatus === 'online' ? 'Connecté 📡' : 'Hors Ligne 📴'}

Ceci est un message d'urgence généré via l'application AfriSOS. Merci d'intervenir ou de contacter les secours.`;

      setDrillReport({
        gpsAvailable: gpsOk,
        gpsText,
        batteryText,
        contactsCount: contacts.length,
        messagePreview: previewMsg
      });
    } catch (e) {
      console.warn('[SOSModal] Drill check warning:', e);
    } finally {
      setIsLoadingStatus(false);
      isDrillCountdownRef.current = false;
    }
  };

  // Execute SOS Triggering with anti-double-tap protection
  const executeTriggerSOS = async () => {
    if (isTriggering || !triggerSub.active) return;
    setIsTriggering(true);
    setIsLoadingStatus(true);
    setNoticeMessage("Envoi en cours…");
    try {
      const pos = positionResult || await LocationService.getCurrentPosition();
      const dev = deviceStatus || await DeviceStatusService.getDeviceStatus();

      let ensuredShareId = activeShareId;
      // Le lien de suivi se crée en même temps que l'enregistrement du SOS (plus de temps perdu à attendre).
      const sharePromise: Promise<string | null> = (!ensuredShareId && pos && pos.locationAvailable)
        ? ShareLocationService.createShare(pos, auth?.currentUser?.uid || user.id, firstNameOnly, 60)
            .then((shared) => shared.shareId as string)
            .catch(() => null)
        : Promise.resolve(null);

      const created = await SOSRepository.triggerSOS({
        emergencyType: selectedEmergencyType,
        cityPreset: selectedCity,
        locationData: pos,
        deviceStatus: dev,
        emergencyContactsNotified: contacts.map(c => c.id)
      });

      const newShareId = await sharePromise;
      if (newShareId) {
        ensuredShareId = newShareId;
        setActiveShareId(newShareId);
      }
      if (ensuredShareId) {
        created.shareId = ensuredShareId;
        SOSRepository.setActiveSOS(created);
      }

      setActiveSOS(created);
      setContactNotifications({});
      setNoticeMessage("✅ SOS enregistré. Alerte de tes proches en cours…");
      setIsLoadingStatus(false);
      setIsTriggering(false);

      let sentCount = 0;
      const isOnlineNow = typeof navigator === 'undefined' ? true : navigator.onLine !== false;

      // L'envoi aux proches (SMS, notification) se fait en arrière-plan : l'écran n'attend plus.
      void (async () => {
      if (isOnlineNow) {
        let token = '';
        if (auth?.currentUser && typeof auth.currentUser.getIdToken === 'function') {
          try {
            token = await auth.currentUser.getIdToken();
          } catch {
            token = '';
          }
        }

        const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
        let timeoutId: any = null;
        const timeoutPromise = new Promise<null>((resolve) => {
          timeoutId = setTimeout(() => {
            if (controller) controller.abort();
            resolve(null);
          }, SOS_NOTIFY_TIMEOUT_MS);
        });

        try {
          const fetchPromise = fetch('/api/sos/notify-contacts', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              ...(token ? { 'Authorization': `Bearer ${token}` } : {})
            },
            body: JSON.stringify({
              sosId: created.id,
              shareId: ensuredShareId || undefined,
              skipSms: getSosSendMode() === 'manual' ? true : undefined,
              contacts: contacts.slice(0, 5).map(c => ({
                id: c.id,
                name: c.name,
                relation: c.relation,
                phone: c.phone
              }))
            }),
            ...(controller ? { signal: controller.signal } : {})
          });

          const res = await Promise.race([fetchPromise, timeoutPromise]);
          if (res && typeof (res as Response).json === 'function') {
            const response = res as Response;
            const data = await response.json().catch(() => null);
            const initialStatuses: Record<string, 'livré' | 'échec'> = {};

            if (
              response.ok &&
              response.status !== 403 &&
              response.status !== 429 &&
              data &&
              data.disabled !== true
            ) {
              const resultsList: any[] = Array.isArray(data.results) ? data.results : [];
              for (const r of resultsList) {
                if (!r || typeof r !== 'object') continue;
                const cid = r.contactId || r.id;
                const st = String(r.status || '').toLowerCase().trim();
                const isSuccess =
                  r.ok === true ||
                  r.success === true ||
                  st === 'envoyé' ||
                  st === 'envoye' ||
                  st === 'sent' ||
                  st === 'livré' ||
                  st === 'livre' ||
                  st === 'delivered';
                if (isSuccess) {
                  sentCount += 1;
                  if (cid) initialStatuses[cid] = 'livré';
                } else if (cid) {
                  initialStatuses[cid] = 'échec';
                }
              }
            } else if (data && Array.isArray(data.results)) {
              for (const r of data.results) {
                const cid = r?.contactId || r?.id;
                if (cid) initialStatuses[cid] = 'échec';
              }
            }

            if (Object.keys(initialStatuses).length > 0) {
              setContactNotifications((prev) => ({ ...prev, ...initialStatuses }));
            }
            if (data && typeof data.message === 'string' && sentCount === 0 && (data.disabled === true || data.smsReason || data.success === false)) {
              setSmsNotice(String(data.message).slice(0, 400));
            }
          }
        } catch (err) {
          console.warn('[SOSModal] Server SMS notify-contacts warning:', err);
        } finally {
          if (timeoutId) clearTimeout(timeoutId);
          created.contactsNotificationAttempted = true;
          created.contactsNotificationConfirmed = sentCount > 0;
          created.contactsNotifiedAt = new Date().toISOString();
          SOSRepository.setActiveSOS(created);
          setActiveSOS({ ...created });
        }
      }

      if (sentCount > 0 && contacts.length > 0) {
        setNoticeMessage(formatSosSentSmsMessage(sentCount));
      } else {
        setNoticeMessage(SOS_NO_AUTO_SMS_MESSAGE);
      }
      })().catch((bgErr) => console.warn('[SOSModal] Background notify error:', bgErr));
    } catch (e) {
      console.error('[SOSModal] Trigger error:', e);
      setNoticeMessage("Échec du déclenchement SOS. Veuillez réessayer.");
      setTimeout(() => setNoticeMessage(null), 4000);
    } finally {
      setIsLoadingStatus(false);
      setIsTriggering(false);
    }
  };

  executeTriggerRef.current = executeTriggerSOS;

  // Retry offline SOS synchronization
  const handleRetrySync = async () => {
    if (!navigator.onLine) {
      setNoticeMessage("Toujours hors connexion. Synchronisation dès que le réseau sera rétabli.");
      setTimeout(() => setNoticeMessage(null), 3000);
      return;
    }
    setIsLoadingStatus(true);
    try {
      await SOSRepository.flushQueue();
      await SOSRepository.syncPendingSOSNotification();
      const updated = SOSRepository.getActiveSOS();
      setActiveSOS(updated);
      setNoticeMessage("Synchronisation terminée.");
      setTimeout(() => setNoticeMessage(null), 3000);
    } catch (e) {
      console.error('[SOSModal] Retry sync failed:', e);
    } finally {
      setIsLoadingStatus(false);
    }
  };

  // Resolve active SOS
  const handleResolveSOS = async () => {
    if (!activeSOS || isResolving) return;
    setIsResolving(true);
    try {
      const resolved = await SOSRepository.resolveSOS(activeSOS.id, "SOS clôturé par l'utilisateur (en sécurité).");
      if (activeShareId) {
        const currentUid = auth?.currentUser?.uid || user.id;
        await ShareLocationService.revokeShare(activeShareId, currentUid).catch(() => {});
        setActiveShareId(null);
      }
      setActiveSOS(null);
      setNoticeMessage("🟢 SOS clôturé avec succès. Vous êtes en sécurité.");
      setTimeout(() => setNoticeMessage(null), 4000);
    } catch (e) {
      console.error('[SOSModal] Resolve error:', e);
    } finally {
      setIsResolving(false);
    }
  };

  // Arrêter manuellement le partage de position en direct
  const handleStopShareLocation = async () => {
    if (!activeShareId) return;
    const currentUid = auth?.currentUser?.uid || user.id;
    await ShareLocationService.revokeShare(activeShareId, currentUid);
    setActiveShareId(null);
    setNoticeMessage("🛑 Partage de position en direct arrêté.");
    setTimeout(() => setNoticeMessage(null), 3500);
  };

  // Trigger Official Phone Call
  const triggerEmergencyCall = (type: string, number: string) => {
    const rawNumber = number.split('/')[0].replace(/[^0-9+]/g, '').trim();
    setNoticeMessage(`Lancement de l'appel officiel vers ${type} (${rawNumber})...`);
    window.location.href = `tel:${rawNumber}`;
    setTimeout(() => setNoticeMessage(null), 4000);
  };

  // Partage de position sécurisé AfriSOS (/s/<shareId>)
  const handleShareGps = async () => {
    if (!hasRealGps || !positionResult) {
      setNoticeMessage("Position GPS indisponible. Activez votre géolocalisation pour partager votre position.");
      setTimeout(() => setNoticeMessage(null), 4000);
      return;
    }

    const currentAuthUser = auth?.currentUser;
    const userId = currentAuthUser?.uid || user.id;

    try {
      setIsSharingLocation(true);

      const shared = await ShareLocationService.createShare(
        positionResult,
        userId,
        firstNameOnly,
        15
      );
      setActiveShareId(shared.shareId);

      NotificationService.dispatchNotification({
        title: '📍 Partage de Position Créé',
        message: 'Lien de position sécurisé généré et prêt à être partagé (valable 15 min).',
        type: 'security',
        severity: 'modere'
      });

      const shareUrl = ShareLocationService.getFullShareUrl(shared.shareId);

      const shareTitle = "SOS AfriSOS - Position d'urgence";
      const shareText = `${firstNameOnly} partage sa position d'urgence en direct via AfriSOS (valable 15 min) : ${shareUrl}`;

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
          if (shareErr?.name !== 'AbortError') {
            await copyShareLink(shareUrl);
          }
        }
      } else {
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
      whatsappEnabled: newContactWhatsapp,
      status: 'PENDING'
    });

    setContacts(updated);
    setNewContactName('');
    setNewContactPhone('');
    setNewContactWhatsapp(true);
    setShowAddContact(false);
    setNoticeMessage("Contact ajouté (En attente). Clique sur « Inviter » pour lui envoyer le lien de confirmation.");
    setTimeout(() => setNoticeMessage(null), 4000);
  };

  // Remove Contact
  const handleRemoveContact = (id: string) => {
    const updated = EmergencyContactRepository.remove(id);
    setContacts(updated);
  };

  // Generate 48h verification link (/c/{jeton}) without sending server SMS
  const handleInviteContact = async (contact: EmergencyContact) => {
    if (invitingContactId) return;
    setInvitingContactId(contact.id);
    try {
      const res = await EmergencyContactRepository.inviteContact(contact);
      if (!res.ok) {
        setNoticeMessage(res.error || "Impossible de générer le lien d'invitation.");
        setTimeout(() => setNoticeMessage(null), 4000);
        return;
      }
      const refreshed = EmergencyContactRepository.getAll();
      setContacts(refreshed);
      if (res.inviteUrl) {
        const keyId = res.contactId || contact.id;
        setInviteLinks((prev) => ({
          ...prev,
          [contact.id]: res.inviteUrl!,
          [keyId]: res.inviteUrl!
        }));
      }
      setNoticeMessage(
        res.alreadyVerified
          ? "Ce contact est déjà vérifié."
          : "Lien d'invitation (valable 48h) prêt ! Envoie-le sur WhatsApp ou copie-le."
      );
      setTimeout(() => setNoticeMessage(null), 4000);
    } finally {
      setInvitingContactId(null);
    }
  };

  const handleCopyInviteLink = async (contactId: string, inviteUrl: string) => {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(inviteUrl);
      }
      setCopiedInviteId(contactId);
      setNoticeMessage("Lien d'invitation (48h) copié !");
      setTimeout(() => {
        setCopiedInviteId(null);
        setNoticeMessage(null);
      }, 3000);
    } catch {
      setNoticeMessage(`Lien : ${inviteUrl}`);
      setTimeout(() => setNoticeMessage(null), 5000);
    }
  };

  /** Bouton SMS : en mode automatique, le serveur envoie le SMS ; sinon (ou en cas d'échec) on ouvre le SMS du téléphone. */
  const handleSmsButtonClick = (e: React.MouseEvent, contactId: string, fallbackHref: string) => {
    if (sosSendMode !== 'auto') return; // manuel : le lien sms: s'ouvre normalement
    e.preventDefault();
    setNoticeMessage('Envoi du SMS…');
    (async () => {
      let token = '';
      try {
        if (auth?.currentUser && typeof auth.currentUser.getIdToken === 'function') token = await auth.currentUser.getIdToken();
      } catch {
        token = '';
      }
      const r = await sendAutoSmsToContact({ contactId, sosId: (activeSOS as any)?.id, token });
      if (r.ok) {
        setNoticeMessage('✓ SMS remis à l\'opérateur. S\'il n\'arrive pas, vérifie le numéro et le réseau de ton proche.');
        setTimeout(() => setNoticeMessage(null), 6000);
      } else {
        setNoticeMessage(r.message);
        setTimeout(() => setNoticeMessage(null), 3500);
        window.location.href = fallbackHref;
      }
    })();
  };

  const handleRecordProposedContact = async (contactId: string) => {
    if (!activeSOS) return;
    try {
      const proposedAt = new Date().toISOString();
      const updatedProposed = {
        ...((activeSOS as any).proposedContactsNotified || {}),
        [contactId]: proposedAt
      };
      const updatedSos = { ...activeSOS, proposedContactsNotified: updatedProposed };
      setActiveSOS(updatedSos);
      SOSRepository.setActiveSOS(updatedSos);

      if (navigator.onLine) {
        const { db } = await import('../config/firebase');
        if (db) {
          const { doc, updateDoc } = await import('firebase/firestore');
          const docRef = doc(db, 'sosAlerts', activeSOS.id);
          await updateDoc(docRef, {
            proposedContactsNotified: updatedProposed,
            updatedAt: proposedAt
          });
        }
      }
    } catch (e) {
      console.warn('[SOSModal] Error recording proposed contact:', e);
    }
  };

  const normalizePhoneNumber = (phone: string): string => {
    let clean = phone.replace(/[^0-9+]/g, '');
    if (!clean.startsWith('+')) {
      if (clean.startsWith('00')) {
        clean = '+' + clean.slice(2);
      } else {
        clean = '+225' + clean.replace(/^0+/, '');
      }
    }
    return clean;
  };

  const isValidPhone = (phone: string): boolean => {
    const clean = phone.replace(/[^0-9]/g, '');
    return clean.length >= 8;
  };

  return (
    <div className="fixed inset-0 z-[9999] flex items-end sm:items-center justify-center bg-black/75 light:bg-black/45 backdrop-blur-md p-0 sm:p-4 animate-in fade-in duration-200">
      <div 
        className="afrisos-ios-sos-sheet w-full max-w-lg md:max-w-xl bg-[#0A0A0A] light:bg-[#FFFDF8] text-[#171513] dark:text-white border border-red-500/40 light:border-red-400/50 rounded-t-3xl sm:rounded-3xl p-4 pt-0 sm:p-5 sm:pt-0 shadow-2xl relative overflow-x-hidden max-h-[92vh] max-h-[92dvh] sm:max-h-[88vh] sm:max-h-[88dvh] overflow-y-auto font-sans animate-bottom-sheet afrisos-keyboard-scroll-pad"
        onClick={(e) => e.stopPropagation()}
      >
        {/* 1. EN-TÊTE COMPACT STICKY (Bouton de fermeture toujours visible au défilement) */}
        <div className="afrisos-safe-header sticky top-0 z-30 bg-[#0A0A0A] light:bg-[#FFFDF8] -mx-4 px-4 pt-4 sm:-mx-5 sm:px-5 sm:pt-5 flex items-center justify-between border-b border-white/10 light:border-[#E5E0D5] pb-3 mb-3">
          {/* Top Emergency Glow Accent */}
          <div className={`absolute top-0 left-0 right-0 h-1.5 transition-all ${
            activeSOS ? 'bg-red-600 animate-pulse' : 'bg-gradient-to-r from-red-600 via-[#D4AF37] to-red-600'
          }`} />
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-red-700 via-red-600 to-red-500 text-white shrink-0 flex items-center justify-center shadow-lg shadow-red-600/50 border border-red-400">
              <ShieldAlert className="w-5 h-5 text-white animate-pulse" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-black tracking-wide text-[#171513] dark:text-white flex items-center gap-2 font-serif truncate">
                <span className="text-red-500">🔴</span> URGENCE AFRISOS
                <span className={`text-[9px] px-2 py-0.5 rounded-full uppercase font-mono font-extrabold shrink-0 ${
                  activeSOS 
                    ? activeSOS.status === 'RECEIVED'
                      ? 'bg-red-600 text-white animate-pulse'
                      : 'bg-amber-600 text-white'
                    : 'bg-emerald-600/20 light:bg-emerald-100 text-emerald-400 light:text-emerald-900 border border-emerald-500/40 light:border-emerald-300'
                }`}>
                  {activeSOS ? (activeSOS.status === 'RECEIVED' ? '🚨 TRANSMIS' : '📴 EN ATTENTE') : 'PRÊT'}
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
            className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-full bg-white/5 light:bg-[#F7F4EC] text-gray-400 light:text-[#57524D] hover:text-white light:hover:text-[#171513] border border-white/10 light:border-[#E5E0D5] flex items-center justify-center active:scale-95 transition-all shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Notice Toast */}
        {noticeMessage && (
          <div className="mb-3 p-3 rounded-2xl bg-[#141414] light:bg-[#F7F4EC] border border-[#D4AF37]/50 light:border-[#D4AF37]/50 text-[#D4AF37] light:text-[#5C4508] text-xs font-bold flex items-center justify-between gap-2 animate-in fade-in">
            <div className="flex items-center gap-2">
              <AlertOctagon className="w-4 h-4 shrink-0 text-[#D4AF37] light:text-[#8C6D14]" />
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
                    {activeSOS.status === 'RECEIVED' 
                      ? '🚨 SOS TRANSMIS (SERVEUR & RÉSEAU)' 
                      : activeSOS.status === 'QUEUED_OFFLINE' 
                        ? '📴 SOS EN ATTENTE DE SYNCHRONISATION'
                        : '📡 SOS EN COURS DE TRANSMISSION'}
                  </span>
                </div>
                <span className="text-[10px] font-mono font-bold text-gray-300 light:text-[#57524D] bg-black/60 light:bg-white px-2 py-0.5 rounded-lg border border-red-900/40 light:border-red-200">
                  #{activeSOS.id.slice(-6)}
                </span>
              </div>

              {/* Progression Réelle */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-[10px] font-mono">
                <div className={`p-2 rounded-xl text-center font-bold border ${
                  activeSOS.locationAvailable 
                    ? 'bg-emerald-500/20 light:bg-emerald-100 text-emerald-300 light:text-emerald-900 border-emerald-500/50 light:border-emerald-200'
                    : 'bg-amber-500/20 light:bg-amber-100 text-amber-300 light:text-amber-900 border-amber-500/50 light:border-amber-200'
                }`}>
                  1. {activeSOS.locationAvailable ? 'GPS Réel Acquis' : 'Sans GPS'}
                </div>
                <div className="p-2 rounded-xl text-center font-bold bg-emerald-500/20 light:bg-emerald-100 text-emerald-300 light:text-emerald-900 border-emerald-500/50 light:border-emerald-200">
                  2. Alerte #{activeSOS.emergencyType}
                </div>
                <div className={`p-2 rounded-xl text-center font-bold border ${
                  activeSOS.status === 'RECEIVED' 
                    ? 'bg-emerald-500/20 light:bg-emerald-100 text-emerald-300 light:text-emerald-900 border-emerald-500/50 light:border-emerald-200'
                    : activeSOS.status === 'TRANSMITTING'
                      ? 'bg-amber-500/20 light:bg-amber-100 text-amber-300 light:text-amber-900 border-amber-500/50 light:border-amber-200 animate-pulse'
                      : 'bg-amber-500/20 light:bg-amber-100 text-amber-300 light:text-amber-900 border-amber-500/50 light:border-amber-200'
                }`}>
                  3. {activeSOS.status === 'RECEIVED' ? 'Transmis Réseau' : activeSOS.status === 'TRANSMITTING' ? 'Envoi...' : 'Attente Réseau'}
                </div>
                <div className="p-2 rounded-xl text-center font-bold bg-emerald-500/20 light:bg-emerald-100 text-emerald-300 light:text-emerald-900 border-emerald-500/50 light:border-emerald-200">
                  4. Cercle ({contacts.length})
                </div>
              </div>

              {/* Bouton de synchronisation offline si réseau revenu */}
              {activeSOS.status === 'QUEUED_OFFLINE' && (
                <div className="flex items-center justify-between p-2 rounded-xl bg-amber-500/10 light:bg-amber-50 border border-amber-500/30 light:border-amber-400 text-amber-400 light:text-amber-900 text-xs">
                  <span className="text-[11px]">En attente de connexion pour transmission centrale.</span>
                  <button
                    onClick={handleRetrySync}
                    disabled={isLoadingStatus}
                    className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-500 text-white font-bold text-[10px] flex items-center gap-1 cursor-pointer"
                  >
                    <RefreshCw className={`w-3 h-3 ${isLoadingStatus ? 'animate-spin' : ''}`} />
                    <span>Synchroniser</span>
                  </button>
                </div>
              )}

              {/* SECTION: PRÉVENIR MES PROCHES */}
              <div className="border-t border-red-900/50 light:border-red-200 pt-3 mt-3 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-black uppercase text-red-400 light:text-red-700 tracking-wider flex items-center gap-1.5 font-serif">
                    <Users className="w-4 h-4 shrink-0" />
                    <span>📢 Prévenir mes proches</span>
                  </h3>
                  {contacts.length > 1 && (
                    <button
                      onClick={() => setAutoContactIndex(0)}
                      className="px-2.5 py-1 rounded-xl bg-red-600 hover:bg-red-500 text-white font-extrabold text-[10px] tracking-wide uppercase transition-all shadow cursor-pointer active:scale-95"
                    >
                      🚀 Prévenir tout le monde
                    </button>
                  )}
                </div>

                {/* Séquence automatique (Prévenir tout le monde) */}
                {autoContactIndex !== null && contacts[autoContactIndex] && (() => {
                  const currentContact = contacts[autoContactIndex];
                  const normPhone = normalizePhoneNumber(currentContact.phone);
                  const isPhoneOk = isValidPhone(currentContact.phone);
                  const isOnline = navigator.onLine;

                  // Pre-filled short message construction (strictly https://afrisos.online/s/<shareId>, first name only)
                  const zoneName = positionResult?.addressName || lastKnownPosition?.addressName || lastKnownPosition?.city || selectedCity.name;
                  const positionLink = activeShareId
                    ? ShareLocationService.getFullShareUrl(activeShareId)
                    : null;
                  const positionText = positionLink
                    ? `Position en direct : ${positionLink}`
                    : lastKnownPosition
                      ? `Dernier lieu connu : https://maps.google.com/?q=${lastKnownPosition.lat.toFixed(5)},${lastKnownPosition.lng.toFixed(5)}`
                      : "Position indisponible";
                  const shortMsg = `${firstNameOnly} a déclenché une alerte SOS AfriSOS à ${zoneName}. ${positionText}. Appelle-le ou prévenez les secours (170/180/185).`;

                  return (
                    <div className="p-3.5 rounded-2xl bg-red-950/60 light:bg-red-50/80 border-2 border-red-500 space-y-2 animate-in zoom-in-95">
                      <div className="flex justify-between items-center">
                        <span className="text-[10px] font-mono font-black text-red-400 uppercase tracking-widest">
                          Séquence en cours : {autoContactIndex + 1} / {contacts.length}
                        </span>
                        <button
                          onClick={() => setAutoContactIndex(null)}
                          className="text-gray-400 hover:text-white"
                          title="Arrêter la séquence"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                      <p className="text-xs font-semibold text-gray-200 light:text-gray-800">
                        Envoyez l'alerte à <strong className="text-white light:text-black">{currentContact.name}</strong> ({currentContact.relation}) :
                      </p>
                      
                      {!isPhoneOk && (
                        <div className="p-2 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-[10px] font-bold">
                          ⚠️ Numéro invalide : {currentContact.phone}
                        </div>
                      )}

                      <div className="flex gap-2">
                        <a
                          href={`sms:${normPhone}?body=${encodeURIComponent(shortMsg)}`}
                          onClick={(e) => {
                            handleSmsButtonClick(e, currentContact.id, `sms:${normPhone}?body=${encodeURIComponent(shortMsg)}`);
                            handleRecordProposedContact(currentContact.id);
                            if (autoContactIndex + 1 < contacts.length) {
                              setAutoContactIndex(autoContactIndex + 1);
                            } else {
                              setAutoContactIndex(null);
                              setNoticeMessage("✓ Tous vos contacts ont été traités !");
                              setTimeout(() => setNoticeMessage(null), 3000);
                            }
                          }}
                          className="flex-1 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-black text-xs flex items-center justify-center gap-1.5 shadow"
                        >
                          <MessageSquare className="w-4 h-4" />
                          <span>SMS</span>
                        </a>

                        {currentContact.whatsappEnabled && (
                          <a
                            href={isOnline ? `https://wa.me/${normPhone.replace(/[^0-9]/g, '')}?text=${encodeURIComponent(shortMsg)}` : '#'}
                            onClick={(e) => {
                              if (!isOnline) {
                                e.preventDefault();
                                return;
                              }
                              handleRecordProposedContact(currentContact.id);
                              if (autoContactIndex + 1 < contacts.length) {
                                setAutoContactIndex(autoContactIndex + 1);
                              } else {
                                setAutoContactIndex(null);
                                setNoticeMessage("✓ Tous vos contacts ont été traités !");
                                setTimeout(() => setNoticeMessage(null), 3000);
                              }
                            }}
                            className={`flex-1 py-2.5 rounded-xl font-black text-xs flex items-center justify-center gap-1.5 shadow ${
                              isOnline
                                ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                                : 'bg-gray-800 text-gray-500 border border-gray-700/40 cursor-not-allowed'
                            }`}
                            title={isOnline ? "WhatsApp" : "WhatsApp nécessite Internet (Hors ligne)"}
                          >
                            <Send className="w-4 h-4" />
                            <span>WhatsApp</span>
                          </a>
                        )}
                      </div>
                      {!isOnline && currentContact.whatsappEnabled && (
                        <p className="text-[9px] font-mono text-amber-500 light:text-amber-900 text-center">
                          ℹ️ WhatsApp est désactivé hors ligne (SMS disponible).
                        </p>
                      )}
                    </div>
                  );
                })()}

                {/* Liste standard des contacts avec bouton unitaire */}
                {contacts.length === 0 ? (
                  <div className="p-3.5 rounded-2xl bg-black/40 light:bg-[#FAF7F0] border border-gray-800/80 light:border-[#E5E0D5] text-center space-y-2">
                    <p className="text-xs text-gray-400 light:text-[#57524D] font-bold">
                      ⚠️ Aucun contact de confiance enregistré pour vous aider.
                    </p>
                    <button
                      onClick={() => {
                        setShowAddContact(true);
                      }}
                      className="px-3 py-1.5 rounded-xl bg-[var(--afrisos-gold)] hover:bg-[var(--afrisos-gold-light)] text-black font-black text-[10px] uppercase tracking-wide cursor-pointer transition-all active:scale-95"
                    >
                      Ajouter un contact d'urgence
                    </button>
                    <div className="border-t border-gray-800/80 light:border-[#E5E0D5] pt-2 mt-2 space-y-1">
                      <span className="text-[10px] uppercase tracking-wider text-gray-400 block font-bold">Secours Officiels Directs :</span>
                      <div className="flex items-center justify-center gap-2">
                        <button onClick={() => triggerEmergencyCall('Police Secours', '170')} className="px-3 py-1 rounded-xl bg-white/5 border border-gray-800 text-[10px] text-gray-300 font-bold hover:text-white">Police (170)</button>
                        <button onClick={() => triggerEmergencyCall('Sapeurs-Pompiers', '180')} className="px-3 py-1 rounded-xl bg-white/5 border border-gray-800 text-[10px] text-gray-300 font-bold hover:text-white">Pompiers (180)</button>
                        <button onClick={() => triggerEmergencyCall('SAMU', '185')} className="px-3 py-1 rounded-xl bg-white/5 border border-gray-800 text-[10px] text-gray-300 font-bold hover:text-white">SAMU (185)</button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                    {contacts.map((c) => {
                      const normPhone = normalizePhoneNumber(c.phone);
                      const isPhoneOk = isValidPhone(c.phone);
                      const isOnline = navigator.onLine;

                      // Pre-filled short message construction (strictly https://afrisos.online/s/<shareId>, first name only)
                      const zoneName = positionResult?.addressName || lastKnownPosition?.addressName || lastKnownPosition?.city || selectedCity.name;
                      const positionLink = activeShareId
                        ? ShareLocationService.getFullShareUrl(activeShareId)
                        : null;
                      const positionText = positionLink
                        ? `Position en direct : ${positionLink}`
                        : lastKnownPosition
                          ? `Dernier lieu connu : https://maps.google.com/?q=${lastKnownPosition.lat.toFixed(5)},${lastKnownPosition.lng.toFixed(5)}`
                          : "Position indisponible";
                      const shortMsg = `${firstNameOnly} a déclenché une alerte SOS AfriSOS à ${zoneName}. ${positionText}. Appelle-le ou prévenez les secours (170/180/185).`;

                      const isProposed = Boolean((activeSOS as any).proposedContactsNotified?.[c.id]);

                      return (
                        <div 
                          key={c.id} 
                          className="p-2.5 rounded-2xl bg-black/40 light:bg-[#FAF7F0] border border-white/5 light:border-[#E5E0D5] flex items-center justify-between gap-3 text-xs"
                        >
                          <div className="min-w-0 flex-1">
                            <span className="font-bold text-[#171513] dark:text-white block truncate">
                              {c.name} <span className="text-[10px] text-[var(--afrisos-gold)] font-bold">({c.relation})</span>
                            </span>
                            <span className="text-[10px] text-gray-400 font-mono font-bold block truncate">
                              {c.phone} {!isPhoneOk && <span className="text-red-500 ml-1 font-bold font-sans">(Invalide)</span>}
                            </span>
                            {contactNotifications[c.id] && (
                              <span
                                data-testid={`sos-notif-status-${c.id}`}
                                className={`text-[10px] font-mono font-bold inline-flex items-center gap-1 mt-0.5 px-1.5 py-0.5 rounded ${
                                  contactNotifications[c.id] === 'livré'
                                    ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40'
                                    : 'bg-red-500/20 text-red-400 border border-red-500/40'
                                }`}
                              >
                                SMS : {contactNotifications[c.id]}
                              </span>
                            )}
                            {isProposed && (
                              <span className="text-[9px] text-emerald-400 light:text-emerald-700 font-bold flex items-center gap-0.5 mt-0.5 animate-pulse font-sans">
                                <Check className="w-3.5 h-3.5" /> Alerte proposée ({new Date((activeSOS as any).proposedContactsNotified[c.id]).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })})
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <a
                              href={isPhoneOk ? `sms:${normPhone}?body=${encodeURIComponent(shortMsg)}` : '#'}
                              onClick={(e) => {
                                if (!isPhoneOk) {
                                  e.preventDefault();
                                  setNoticeMessage(`⚠️ Numéro de téléphone invalide pour ${c.name}.`);
                                  setTimeout(() => setNoticeMessage(null), 3000);
                                  return;
                                }
                                handleSmsButtonClick(e, c.id, `sms:${normPhone}?body=${encodeURIComponent(shortMsg)}`);
                                handleRecordProposedContact(c.id);
                              }}
                              className={`px-2.5 py-1.5 rounded-xl text-xs font-black flex items-center gap-1 min-h-[38px] ${
                                isPhoneOk
                                  ? 'bg-blue-600/20 text-blue-400 hover:bg-blue-600 hover:text-white transition-all'
                                  : 'bg-gray-800 text-gray-500 border border-gray-700/40 cursor-not-allowed'
                              }`}
                              title="Envoyer SMS"
                            >
                              <MessageSquare className="w-3.5 h-3.5" />
                              <span>SMS</span>
                            </a>

                            {c.whatsappEnabled && (
                              <a
                                href={(isPhoneOk && isOnline) ? `https://wa.me/${normPhone.replace(/[^0-9]/g, '')}?text=${encodeURIComponent(shortMsg)}` : '#'}
                                target={(isPhoneOk && isOnline) ? "_blank" : undefined}
                                rel={(isPhoneOk && isOnline) ? "noopener noreferrer" : undefined}
                                onClick={(e) => {
                                  if (!isPhoneOk) {
                                    e.preventDefault();
                                    setNoticeMessage(`⚠️ Numéro de téléphone invalide.`);
                                    setTimeout(() => setNoticeMessage(null), 3000);
                                    return;
                                  }
                                  if (!isOnline) {
                                    e.preventDefault();
                                    setNoticeMessage("⚠️ Hors connexion : WhatsApp nécessite une connexion Internet.");
                                    setTimeout(() => setNoticeMessage(null), 3500);
                                    return;
                                  }
                                  handleRecordProposedContact(c.id);
                                }}
                                className={`px-2.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1 min-h-[38px] ${
                                  (isPhoneOk && isOnline)
                                    ? 'bg-emerald-600/20 text-emerald-400 hover:bg-emerald-600 hover:text-white transition-all'
                                    : 'bg-gray-800 text-gray-500 border border-gray-700/40 cursor-not-allowed'
                                }`}
                                title={isOnline ? "WhatsApp" : "WhatsApp désactivé hors ligne"}
                              >
                                <Send className="w-3.5 h-3.5" />
                                <span>WhatsApp</span>
                              </a>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
                {smsNotice && (
                  <div className="p-2.5 rounded-xl bg-amber-500/10 light:bg-amber-50 border border-amber-500/30 light:border-amber-400 text-xs font-semibold text-amber-200 light:text-amber-950">
                    {smsNotice}
                  </div>
                )}
                {Object.entries(contactNotifications).filter(([cid]) => !contacts.some((c) => c.id === cid)).length > 0 && (
                  <div className="p-2.5 rounded-xl bg-black/40 border border-white/10 space-y-1 text-xs font-mono">
                    {Object.entries(contactNotifications)
                      .filter(([cid]) => !contacts.some((c) => c.id === cid))
                      .map(([cid, st]) => (
                        <div key={cid} data-testid={`sos-notif-status-${cid}`} className="flex items-center justify-between">
                          <span className="text-gray-300">Notification #{cid}</span>
                          <span className={st === 'livré' ? 'text-emerald-400 font-bold' : 'text-red-400 font-bold'}>
                            {st}
                          </span>
                        </div>
                      ))}
                  </div>
                )}
                {!auth?.currentUser && (
                  <p data-testid="sos-guest-warning" className="text-[9px] font-mono text-amber-500 light:text-amber-900 bg-amber-500/10 light:bg-amber-50 p-1.5 rounded-xl border border-amber-500/30 light:border-amber-400 text-center font-bold">
                    ⚠️ Vous n'êtes pas connecté : l'alerte reste sur ce téléphone et n'est pas transmise au réseau. Utilisez les boutons SMS/WhatsApp et appelez les secours.
                  </p>
                )}
                {!hasRealGps && (
                  <p className="text-[9px] font-mono text-amber-500 light:text-amber-900 bg-amber-500/10 light:bg-amber-50 p-1.5 rounded-xl border border-amber-500/30 light:border-amber-400 text-center font-bold">
                    ⚠️ Position GPS indisponible : les messages d'alerte SOS seront envoyés sans lien de cartographie.
                  </p>
                )}
              </div>

              <div className="flex gap-2 pt-1">
                {onViewOnMap && activeSOS.location && (
                  <button
                    onClick={() => {
                      onViewOnMap(activeSOS.location!.lat, activeSOS.location!.lng);
                      onClose();
                    }}
                    className="flex-1 min-h-[44px] py-2.5 px-3 rounded-xl bg-[#141414] light:bg-[#F7F4EC] hover:bg-[#1A1A1A] text-[#171513] dark:text-white font-bold text-xs flex items-center justify-center gap-1.5 border border-white/10 light:border-[#E5E0D5] active:scale-[0.98] transition-all cursor-pointer"
                  >
                    <Navigation className="w-3.5 h-3.5 text-[#D4AF37] light:text-[#A98720]" />
                    <span>Voir sur la Carte</span>
                  </button>
                )}
                <button
                  onClick={handleResolveSOS}
                  disabled={isResolving}
                  className="flex-1 min-h-[44px] py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs flex items-center justify-center gap-1.5 shadow active:scale-[0.98] transition-all cursor-pointer disabled:opacity-50"
                >
                  {isResolving ? (
                    <RefreshCw className="w-4 h-4 animate-spin" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4" />
                  )}
                  <span>{isResolving ? 'Clôture...' : 'Clôturer (En sécurité)'}</span>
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
                  {hasRealGps ? `GPS acquis (±${positionResult?.accuracy}m) — Diffusion d'urgence` : `GPS indisponible — Envoi de l'alerte d'urgence`}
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
                <span className="text-[10px] text-gray-400 light:text-[#57524D]">Type d'urgence réel</span>
              </div>

              {!triggerSub.active && (
                <div className="p-3 rounded-xl bg-amber-500/15 light:bg-amber-50 border border-amber-500/40 light:border-amber-300 text-amber-300 light:text-amber-800 text-xs font-semibold flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-400 light:text-amber-700 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-bold block text-amber-200 light:text-amber-900">SOS Numérique Désactivé</span>
                    Le déclenchement d'alerte réseau est temporairement désactivé par l'administration. Utilisez directement les numéros de secours officiels ci-dessous.
                  </div>
                </div>
              )}

              {/* Sélection du Type d'Urgence Officiel */}
              <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
                {[
                  { id: 'SECURITY', label: '🛡 Sécurité' },
                  { id: 'MEDICAL', label: '🚑 Médical' },
                  { id: 'ACCIDENT', label: '🚗 Accident' },
                  { id: 'FIRE', label: '🔥 Incendie' },
                  { id: 'GENERIC', label: '⚠️ Danger' },
                ].map((t) => {
                  const isSel = selectedEmergencyType === t.id;
                  return (
                    <button
                      key={t.id}
                      onClick={() => setSelectedEmergencyType(t.id as SOSEmergencyType)}
                      disabled={!triggerSub.active}
                      className={`urgency-card emergency-type-item ${isSel ? 'selected active' : ''} min-h-[44px] p-1.5 rounded-xl text-xs transition-all border ${
                        !triggerSub.active
                          ? 'opacity-50 cursor-not-allowed border-white/5 bg-black/20 text-gray-500'
                          : isSel
                            ? 'border-[#D4AF37] bg-[#D4AF37] text-black light:text-[#050505] font-black shadow-sm cursor-pointer'
                            : 'border-white/10 light:border-[#D5CEBF] bg-black/30 light:bg-[#F5F5F0] text-gray-300 light:text-[#1A1A1A] font-semibold hover:text-white light:hover:bg-[#EAE6DD] cursor-pointer'
                      }`}
                    >
                      <span className="label text-gray-300 light:text-[#1A1A1A] font-semibold">{t.label}</span>
                    </button>
                  );
                })}
              </div>

              <button
                onClick={startTriggerCountdown}
                disabled={isTriggering || isCountingDown || isLoadingStatus || !triggerSub.active}
                className={`w-full py-4 rounded-2xl font-black text-xs sm:text-sm shadow-xl flex items-center justify-center gap-2 transition-all active:scale-[0.98] group uppercase tracking-wider min-h-[52px] ${
                  !triggerSub.active
                    ? 'bg-gray-800/80 text-gray-400 border border-gray-700/60 cursor-not-allowed'
                    : 'bg-gradient-to-r from-red-600 via-rose-600 to-red-600 hover:from-red-500 hover:to-red-500 text-white shadow-red-600/30 cursor-pointer'
                }`}
              >
                <AlertOctagon className="w-6 h-6 animate-pulse group-hover:scale-110 transition-transform shrink-0" />
                <span>
                  {!triggerSub.active
                    ? 'DÉCLENCHEMENT INDISPONIBLE (VOIR SECOURS CI-DESSOUS)'
                    : isTriggering
                      ? 'DÉCLENCHEMENT EN COURS...'
                      : 'DÉCLENCHER LE SOS RÉEL'}
                </span>
              </button>

              {isFounder && (
                <button
                  type="button"
                  onClick={startDrillCountdown}
                  disabled={isTriggering || isCountingDown || isLoadingStatus}
                  className="w-full py-3 rounded-2xl font-bold text-xs border border-[#D4AF37]/40 bg-[#D4AF37]/10 hover:bg-[#D4AF37]/20 text-[#D4AF37] light:text-[#8C6D14] flex items-center justify-center gap-2 transition-all active:scale-[0.98] cursor-pointer min-h-[44px]"
                >
                  <span>🧪 Tester le SOS à blanc (aucun envoi)</span>
                </button>
              )}

              {isFounder && drillReport && (
                <div
                  data-testid="sos-drill-report"
                  className="p-3.5 rounded-2xl bg-amber-950/40 light:bg-amber-50 border-2 border-amber-500/70 space-y-2.5 text-xs animate-in fade-in"
                >
                  <div className="px-2.5 py-1.5 rounded-xl bg-amber-500 text-black font-black text-center uppercase tracking-wider text-[11px] font-mono">
                    EXERCICE — AUCUNE ALERTE ENVOYÉE
                  </div>
                  <div className="space-y-1 font-mono text-[11px] text-gray-200 light:text-[#171513]">
                    <div className="flex justify-between gap-2">
                      <span className="text-gray-400 light:text-[#57524D]">GPS :</span>
                      <span className="font-bold text-right">{drillReport.gpsText}</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-gray-400 light:text-[#57524D]">Batterie :</span>
                      <span className="font-bold">{drillReport.batteryText}</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-gray-400 light:text-[#57524D]">Contacts configurés :</span>
                      <span className="font-bold">{drillReport.contactsCount} contact(s)</span>
                    </div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-black/50 light:bg-white border border-white/10 light:border-[#E5E0D5] space-y-1">
                    <span className="text-[10px] font-mono uppercase text-[#D4AF37] light:text-[#8C6D14] font-bold block">
                      Aperçu du message d'urgence :
                    </span>
                    <pre className="text-[10px] text-gray-300 light:text-[#171513] whitespace-pre-wrap font-mono leading-relaxed">
                      {drillReport.messagePreview}
                    </pre>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setDrillReport(null);
                      setIsDrillMode(false);
                    }}
                    className="w-full py-2 rounded-xl bg-white/10 light:bg-[#EAE5D9] text-gray-200 light:text-[#171513] font-bold text-[11px] hover:bg-white/20 cursor-pointer"
                  >
                    Fermer l'exercice
                  </button>
                </div>
              )}

              <p className="text-[10px] text-gray-400 light:text-[#57524D] text-center italic">
                {hasRealGps ? `GPS réel actif (±${positionResult?.accuracy}m).` : `⚠️ GPS indisponible. Activez la géolocalisation pour inclure vos coordonnées.`}
              </p>
            </div>
          )}
        </div>

        {/* 3. SERVICES D'URGENCE SOUVERAINS (Résolution Officielle GSPM / SAMU / Police) */}
        {resolvedServices && (
          <div className="space-y-2 mb-4">
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold text-gray-300 light:text-[#57524D] uppercase tracking-wider font-mono flex items-center gap-1.5">
                <span>📞</span> SERVICES DE SECOURS OFFICIELS
              </p>
              <span className="text-[9px] text-emerald-400 light:text-emerald-800 font-mono flex items-center gap-1 font-bold">
                <ShieldCheck className="w-3 h-3" /> VERIFIED_OFFICIAL
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {/* Sapeurs-Pompiers */}
              <div className="flex items-center justify-between p-3 rounded-2xl bg-[#141414] light:bg-[#F7F4EC] border border-orange-500/40 light:border-orange-300">
                <div className="flex items-center gap-2.5 min-w-0 pr-2">
                  <span className="text-xl shrink-0">🚒</span>
                  <div className="min-w-0">
                    <h4 className="font-bold text-xs text-[#171513] dark:text-white truncate" title={resolvedServices.pompiers.officialCenterName}>
                      {resolvedServices.pompiers.officialCenterName || 'Sapeurs-Pompiers'}
                    </h4>
                    <p className="text-xs font-mono font-black text-orange-400 light:text-orange-700">{resolvedServices.pompiers.primaryNumber}</p>
                  </div>
                </div>
                <button
                  onClick={() => triggerEmergencyCall('Sapeurs-Pompiers', resolvedServices.pompiers.primaryNumber)}
                  className="px-4 py-3 rounded-xl bg-orange-600 text-white font-extrabold text-xs hover:bg-orange-500 transition-all active:scale-95 min-h-[48px] flex items-center justify-center shadow shrink-0 cursor-pointer"
                >
                  APPELER
                </button>
              </div>

              {/* SAMU */}
              <div className="flex items-center justify-between p-3 rounded-2xl bg-[#141414] light:bg-[#F7F4EC] border border-red-500/40 light:border-red-300">
                <div className="flex items-center gap-2.5 min-w-0 pr-2">
                  <span className="text-xl shrink-0">🚑</span>
                  <div className="min-w-0">
                    <h4 className="font-bold text-xs text-[#171513] dark:text-white truncate" title={resolvedServices.samu.officialCenterName}>
                      {resolvedServices.samu.officialCenterName || 'SAMU / Ambulance'}
                    </h4>
                    <p className="text-xs font-mono font-black text-red-400 light:text-red-700">{resolvedServices.samu.primaryNumber}</p>
                  </div>
                </div>
                <button
                  onClick={() => triggerEmergencyCall('SAMU', resolvedServices.samu.primaryNumber)}
                  className="px-4 py-3 rounded-xl bg-red-600 text-white font-extrabold text-xs hover:bg-red-500 transition-all active:scale-95 min-h-[48px] flex items-center justify-center shadow shrink-0 cursor-pointer"
                >
                  APPELER
                </button>
              </div>

              {/* Police Secours */}
              <div className="flex items-center justify-between p-3 rounded-2xl bg-[#141414] light:bg-[#F7F4EC] border border-[#D4AF37]/40 light:border-[#D4AF37]/40">
                <div className="flex items-center gap-2.5 min-w-0 pr-2">
                  <span className="text-xl shrink-0">👮</span>
                  <div className="min-w-0">
                    <h4 className="font-bold text-xs text-[#171513] dark:text-white truncate" title={resolvedServices.police.officialCenterName}>
                      {resolvedServices.police.officialCenterName || 'Police Secours'}
                    </h4>
                    <p className="text-xs font-mono font-black text-[#D4AF37] light:text-[#8C6D14]">{resolvedServices.police.primaryNumber}</p>
                  </div>
                </div>
                <button
                  onClick={() => triggerEmergencyCall('Police Secours', resolvedServices.police.primaryNumber)}
                  className="px-4 py-3 rounded-xl bg-gradient-to-r from-[#E6C65A] via-[#D4AF37] to-[#C59F2D] text-[#050505] font-black text-xs hover:brightness-105 transition-all active:scale-95 min-h-[48px] flex items-center justify-center shadow-sm shrink-0 cursor-pointer"
                >
                  APPELER
                </button>
              </div>

              {/* Gendarmerie */}
              <div className="flex items-center justify-between p-3 rounded-2xl bg-[#141414] light:bg-[#F7F4EC] border border-blue-500/40 light:border-blue-300">
                <div className="flex items-center gap-2.5 min-w-0 pr-2">
                  <span className="text-xl shrink-0">🛡️</span>
                  <div className="min-w-0">
                    <h4 className="font-bold text-xs text-[#171513] dark:text-white truncate" title={resolvedServices.gendarmerie.officialCenterName}>
                      {resolvedServices.gendarmerie.officialCenterName || 'Gendarmerie'}
                    </h4>
                    <p className="text-xs font-mono font-black text-blue-400 light:text-blue-700">{resolvedServices.gendarmerie.primaryNumber}</p>
                  </div>
                </div>
                <button
                  onClick={() => triggerEmergencyCall('Gendarmerie', resolvedServices.gendarmerie.primaryNumber)}
                  className="px-4 py-3 rounded-xl bg-blue-600 text-white font-extrabold text-xs hover:bg-blue-500 transition-all active:scale-95 min-h-[48px] flex items-center justify-center shadow shrink-0 cursor-pointer"
                >
                  APPELER
                </button>
              </div>
            </div>
          </div>
        )}

        {/* 4. POSITION RÉELLE ET ÉTAT DU TÉLÉPHONE */}
        <div className="p-3.5 rounded-2xl bg-[#141414] light:bg-[#F7F4EC] border border-white/10 light:border-[#E5E0D5] mb-4 space-y-2">
          <div className="flex items-center justify-between text-[11px] font-mono text-gray-300 light:text-[#57524D] uppercase font-bold tracking-wider">
            <span className="flex items-center gap-1.5"><MapPin className="w-3.5 h-3.5 text-[#D4AF37] light:text-[#A98720]" /> POSITION GPS & CAPTEURS</span>
            <button onClick={refreshStatus} disabled={isLoadingStatus} className="text-[#D4AF37] light:text-[#A98720] hover:underline flex items-center gap-1 cursor-pointer">
              <RefreshCw className={`w-3 h-3 ${isLoadingStatus ? 'animate-spin' : ''}`} />
              <span>Actualiser</span>
            </button>
          </div>

          <div className="p-2.5 rounded-xl bg-black/40 light:bg-white border border-white/10 light:border-[#E5E0D5] text-xs space-y-1 font-mono">
            <div className="flex justify-between items-center text-gray-300 light:text-[#57524D]">
              <span className="text-gray-400 light:text-[#857F76]">Statut GPS :</span>
              <span className={`font-bold ${hasRealGps ? 'text-emerald-400 light:text-emerald-700' : 'text-amber-400 light:text-amber-700'}`}>
                {hasRealGps ? `GPS réel actif (±${positionResult?.accuracy}m)` : 'Position GPS indisponible'}
              </span>
            </div>
            {hasRealGps && positionResult && (
              <div className="flex justify-between items-center text-gray-300 light:text-[#57524D]">
                <span className="text-gray-400 light:text-[#857F76]">Coordonnées :</span>
                <span className="font-bold text-[#171513] dark:text-white">
                  {positionResult.lat.toFixed(4)}, {positionResult.lng.toFixed(4)}
                </span>
              </div>
            )}
            <div className="flex justify-between items-center text-gray-300 light:text-[#57524D]">
              <span className="text-gray-400 light:text-[#857F76]">Batterie :</span>
              <span className="font-bold text-[#171513] dark:text-white">
                {deviceStatus?.batteryAvailable && deviceStatus.batteryLevel !== null ? `${deviceStatus.batteryLevel}%` : '—'}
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

        {/* 5. CERCLE DE CONFIANCE & DIFFUSION */}
        {(() => {
          const verifiedCount = contacts.filter((c) => c.status === 'VERIFIED').length;
          return (
            <div className="p-4 rounded-2xl bg-[#141414] light:bg-[#F7F4EC] border border-white/10 light:border-[#E5E0D5] space-y-3 mb-4">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2 flex-wrap">
                  <p className="text-xs font-bold text-[#D4AF37] light:text-[#8C6D14] uppercase tracking-wider flex items-center gap-1.5 font-serif">
                    <Users className="w-4 h-4 text-[#D4AF37] light:text-[#8C6D14]" /> 🛡️ CERCLE DE CONFIANCE ({contacts.length})
                  </p>
                  {contacts.length > 0 && (
                    <span
                      data-testid="trusted-circle-summary"
                      className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#D4AF37]/15 text-[#D4AF37] light:bg-[#F5EAC4] light:text-[#8C6D14] border border-[#D4AF37]/30"
                    >
                      {verifiedCount} {verifiedCount > 1 ? 'vérifiés' : 'vérifié'} sur {contacts.length}
                    </span>
                  )}
                </div>
                <button
                  onClick={() => setShowAddContact(!showAddContact)}
                  className="flex items-center gap-1 text-xs text-[#D4AF37] light:text-[#8C6D14] font-bold hover:underline cursor-pointer"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>{showAddContact ? 'Fermer' : 'Ajouter un proche'}</span>
                </button>
              </div>

              {contacts.length > 0 && verifiedCount === 0 && (
                <div
                  data-testid="trusted-circle-unverified-tip"
                  className="p-2.5 rounded-xl bg-amber-500/10 light:bg-amber-50 border border-amber-500/30 light:border-amber-300 text-amber-300 light:text-amber-900 text-[11px] font-semibold flex items-center gap-2"
                >
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-400 light:text-amber-700 shrink-0" />
                  <span>Invite tes proches pour qu'ils soient prévenus automatiquement</span>
                </div>
              )}

              {showAddContact && (
                <form onSubmit={handleAddContact} className="p-3 rounded-xl bg-black/50 light:bg-white border border-white/10 light:border-[#E5E0D5] space-y-2 text-xs animate-in fade-in">
                  <p className="text-[10px] text-gray-400 light:text-[#57524D] font-bold">
                    Indique un numéro qui reçoit des SMS. WhatsApp est un plus, pas une garantie.
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      placeholder="Nom (ex: Maman)"
                      value={newContactName}
                      onChange={(e) => setNewContactName(e.target.value)}
                      required
                      className="px-3 py-2 rounded-xl bg-[#0A0A0A] light:bg-[#F7F4EC] border border-white/10 light:border-[#E5E0D5] text-[#171513] dark:text-white placeholder-gray-500 light:placeholder-[#857F76] focus:outline-none focus:border-[#D4AF37]"
                    />
                    <select
                      value={newContactRelation}
                      onChange={(e) => setNewContactRelation(e.target.value)}
                      className="px-3 py-2 rounded-xl bg-[#0A0A0A] light:bg-[#F7F4EC] border border-white/10 light:border-[#E5E0D5] text-[#171513] dark:text-white focus:outline-none"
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
                    className="w-full px-3 py-2 rounded-xl bg-[#0A0A0A] light:bg-[#F7F4EC] border border-white/10 light:border-[#E5E0D5] text-[#171513] dark:text-white placeholder-gray-500 light:placeholder-[#857F76] focus:outline-none focus:border-[#D4AF37]"
                  />

                  <label className="flex items-center gap-2 text-[10px] text-gray-300 light:text-[#333] cursor-pointer py-0.5 select-none">
                    <input
                      type="checkbox"
                      checked={newContactWhatsapp}
                      onChange={(e) => setNewContactWhatsapp(e.target.checked)}
                    />
                    <span>Ce contact dispose de WhatsApp (optionnel)</span>
                  </label>

                  <p className="text-[10px] text-gray-400 light:text-[#57524D] py-0.5">
                    Le contact sera ajouté avec le statut <strong>En attente</strong>. Utilise ensuite le bouton <strong>Inviter</strong> sur sa carte pour qu'il confirme son accord.
                  </p>

                  <button
                    type="submit"
                    className="w-full py-2.5 min-h-[44px] rounded-xl bg-gradient-to-r from-[#E6C65A] via-[#D4AF37] to-[#C59F2D] text-[#050505] font-black text-xs hover:brightness-105 transition-all cursor-pointer"
                  >
                    Enregistrer
                  </button>
                </form>
              )}

              {contacts.length === 0 ? (
                <p className="text-xs text-gray-400 light:text-[#2C2C2C] font-semibold italic text-center py-2">
                  Aucun contact personnel configuré.
                </p>
              ) : (
                <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                  {contacts.map((c) => {
                    const status: 'PENDING' | 'VERIFIED' | 'OPTED_OUT' =
                      c.status === 'VERIFIED' ? 'VERIFIED' : c.status === 'OPTED_OUT' ? 'OPTED_OUT' : 'PENDING';
                    const statusLabel =
                      status === 'VERIFIED' ? 'Vérifié' : status === 'OPTED_OUT' ? 'Refusé' : 'En attente';
                    const statusBadgeClass =
                      status === 'VERIFIED'
                        ? 'bg-emerald-500/20 text-emerald-400 light:bg-emerald-100 light:text-emerald-800 border-emerald-500/30'
                        : status === 'OPTED_OUT'
                          ? 'bg-red-500/20 text-red-400 light:bg-red-100 light:text-red-800 border-red-500/30'
                          : 'bg-amber-500/20 text-amber-300 light:bg-amber-100 light:text-amber-800 border-amber-500/30';
                    const contactInviteUrl = inviteLinks[c.id] || c.inviteUrl;
                    const inviteWhatsappMsg = `${firstNameOnly} souhaite t'ajouter comme contact de confiance AfriSOS. Confirme ou refuse ici (lien valable 48h) : ${contactInviteUrl || ''}`;

                    return (
                      <div 
                        key={c.id} 
                        className="contact-card p-2.5 rounded-xl bg-black/40 light:bg-[#F5F5F0] border border-white/10 light:border-[#E5E0D5] space-y-2 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-bold text-[#171513] dark:text-white truncate">
                                {c.name} <span className="text-[10px] text-[#D4AF37] light:text-[#8C6D14] font-bold">({c.relation})</span>
                              </span>
                              <span
                                data-testid={`contact-status-pill-${c.id}`}
                                className={`px-1.5 py-0.5 rounded-full text-[9px] font-bold border ${statusBadgeClass}`}
                              >
                                {statusLabel}
                              </span>
                            </div>
                            <span className="text-[10px] text-gray-400 light:text-[#2C2C2C] font-mono font-bold block truncate">{c.phone}</span>
                          </div>

                          <div className="flex items-center gap-1 shrink-0 justify-end">
                            {status !== 'VERIFIED' && (
                              <button
                                type="button"
                                data-testid={`contact-invite-btn-${c.id}`}
                                onClick={() => handleInviteContact(c)}
                                disabled={invitingContactId === c.id}
                                aria-label="Inviter"
                                className="w-8 h-8 rounded-lg bg-[#D4AF37]/20 light:bg-[#F5EAC4] text-[#D4AF37] light:text-[#8C6D14] hover:bg-[#D4AF37] hover:text-black transition-all font-bold text-[11px] flex items-center justify-center cursor-pointer disabled:opacity-50"
                                title="Inviter : générer un lien d'invitation 48h (0 SMS serveur)"
                              >
                                {invitingContactId === c.id ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Share2 className="w-3.5 h-3.5" />}
                              </button>
                            )}
                            <a
                              href={`tel:${c.phone}`}
                              data-testid={`contact-tel-link-${c.id}`}
                              aria-label="Appeler"
                              className="w-8 h-8 rounded-lg bg-white/10 light:bg-[#EFECE3] text-gray-200 light:text-[#1A1A1A] hover:bg-white/20 transition-all font-bold text-[11px] flex items-center justify-center"
                              title="Appeler (fonctionne hors ligne)"
                            >
                              <PhoneCall className="w-3.5 h-3.5" />
                            </a>
                            <a
                              href={`sms:${c.phone}?body=${encodeURIComponent(structuredMessage)}`}
                              data-testid={`contact-sms-link-${c.id}`}
                              onClick={(e) => handleSmsButtonClick(e, c.id, `sms:${c.phone}?body=${encodeURIComponent(structuredMessage)}`)}
                              className="h-8 px-2 rounded-lg bg-blue-600/20 light:bg-[#EBF3FE] text-blue-400 light:text-[#004085] hover:bg-blue-600 hover:text-white transition-all font-black text-[10px] flex items-center gap-1"
                              title="Envoyer SMS"
                            >
                              <MessageSquare className="w-3 h-3 text-blue-400 light:text-[#004085]" />
                              <span>SMS</span>
                            </a>
                            <a
                              href={`https://wa.me/${c.phone.replace(/[^0-9]/g, '')}?text=${encodeURIComponent(structuredMessage)}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              aria-label="WhatsApp"
                              className="btn-whatsapp-action btn-whatsapp h-8 px-2 rounded-lg bg-emerald-600/20 light:bg-[#E8F8F5] text-emerald-400 light:text-[#075E54] hover:bg-emerald-600 hover:text-white transition-all font-bold text-[10px] flex items-center gap-1"
                              title="WhatsApp"
                            >
                              <Send className="w-3 h-3 text-emerald-400 light:text-[#075E54]" />
                              <span>WA</span>
                            </a>
                            <button
                              onClick={() => handleRemoveContact(c.id)}
                              className="w-8 h-8 rounded-lg bg-white/5 light:bg-[#EFECE3] text-gray-400 light:text-[#1A1A1A] hover:text-red-500 transition-all flex items-center justify-center cursor-pointer"
                              title="Supprimer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        {contactInviteUrl && status !== 'VERIFIED' && (
                          <div
                            data-testid={`contact-invite-actions-${c.id}`}
                            className="pt-2 border-t border-white/10 light:border-[#E5E0D5] flex items-center justify-between gap-2 flex-wrap"
                          >
                            <span className="text-[10px] text-gray-400 light:text-[#57524D] font-mono truncate max-w-[180px]">
                              {contactInviteUrl}
                            </span>
                            <div className="flex items-center gap-1.5">
                              <a
                                href={`https://wa.me/${c.phone.replace(/[^0-9]/g, '')}?text=${encodeURIComponent(inviteWhatsappMsg)}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                data-testid={`contact-invite-whatsapp-${c.id}`}
                                className="px-2 py-1 rounded-lg bg-emerald-600/20 text-emerald-400 light:bg-emerald-100 light:text-emerald-800 font-bold text-[10px] flex items-center gap-1 hover:bg-emerald-600 hover:text-white transition-all"
                              >
                                <Send className="w-3 h-3" />
                                <span>WA 48h</span>
                              </a>
                              <button
                                type="button"
                                data-testid={`contact-copy-invite-${c.id}`}
                                onClick={() => handleCopyInviteLink(c.id, contactInviteUrl)}
                                className="px-2 py-1 rounded-lg bg-[#D4AF37]/20 text-[#D4AF37] light:bg-[#F5EAC4] light:text-[#8C6D14] font-bold text-[10px] flex items-center gap-1 hover:bg-[#D4AF37] hover:text-black transition-all cursor-pointer"
                              >
                                {copiedInviteId === c.id ? <Check className="w-3 h-3" /> : <Share2 className="w-3 h-3" />}
                                <span className="sr-only">{copiedInviteId === c.id ? 'Copié' : 'Copier le lien'}</span>
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

          <div className={`grid gap-2 pt-2 border-t border-white/10 light:border-[#E5E0D5] ${broadcastSub.visible ? 'grid-cols-2' : 'grid-cols-1'}`}>
            <button
              onClick={handleShareGps}
              disabled={isSharingLocation}
              className="flex items-center justify-center gap-1.5 p-2 rounded-xl bg-[#D4AF37]/15 light:bg-[#F5EAC4] border border-[#D4AF37]/40 light:border-[#D4AF37]/60 text-[#D4AF37] light:text-[#1A1A1A] hover:bg-[#D4AF37] hover:text-black font-black text-xs transition-all active:scale-95 min-h-[44px] disabled:opacity-50 cursor-pointer"
            >
              {isSharingLocation ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin text-[#D4AF37] light:text-[#1A1A1A]" />
              ) : copiedGps ? (
                <Check className="w-3.5 h-3.5 text-emerald-400 light:text-emerald-800" />
              ) : (
                <MapPin className="w-3.5 h-3.5 text-[#D4AF37] light:text-[#1A1A1A]" />
              )}
              <span>{isSharingLocation ? 'Création...' : copiedGps ? 'Lien copié !' : 'Partager Position'}</span>
            </button>
            {broadcastSub.visible && (
              broadcastSub.active ? (
                <a
                  href={`https://wa.me/?text=${encodeURIComponent(structuredMessage)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-whatsapp-broadcast btn-diffusion-whatsapp flex items-center justify-center gap-1.5 p-2 rounded-xl bg-emerald-600/20 light:bg-[#D1F2EB] border border-emerald-500/40 light:border-[#A3E4D7] text-emerald-400 light:text-[#075E54] hover:bg-emerald-600 hover:text-white font-bold text-xs transition-all active:scale-95 min-h-[44px]"
                >
                  <Share2 className="w-3.5 h-3.5 text-emerald-400 light:text-[#075E54]" />
                  <span>Diffusion WhatsApp</span>
                </a>
              ) : (
                <button
                  disabled
                  title="Diffusion WhatsApp temporairement désactivée par le fondateur"
                  className="flex items-center justify-center gap-1.5 p-2 rounded-xl bg-gray-800/50 border border-gray-700/50 text-gray-500 font-bold text-xs min-h-[44px] cursor-not-allowed opacity-60"
                >
                  <Share2 className="w-3.5 h-3.5 text-gray-500" />
                  <span>Diffusion Indisponible</span>
                </button>
              )
            )}
          </div>

          <div className="flex justify-end">
            <SosSendModeSettings onChange={setSosSendModeState} />
          </div>

          {activeSOS && activeShareId && (
            <div className="mt-2 flex items-center justify-between gap-2 rounded-xl bg-emerald-950/30 border border-emerald-500/30 px-3 py-2">
              <span className="text-[11px] font-mono text-emerald-400 truncate">
                🟢 Lien actif : {sovereignShareUrl}
              </span>
              <button
                type="button"
                onClick={handleStopShareLocation}
                className="px-2.5 py-1 rounded-lg bg-red-600 hover:bg-red-500 text-white text-[10px] font-black uppercase tracking-wider shrink-0 cursor-pointer"
              >
                Arrêter le partage
              </button>
            </div>
          )}
            </div>
          );
        })()}

        {/* 6. SUIVI / FERMETURE */}
        <button
          onClick={onClose}
          className="w-full py-3 rounded-2xl bg-white/5 light:bg-[#EAE5D9] text-gray-300 light:text-[#1A1A1A] font-black text-xs border border-white/10 light:border-[#D5CEBF] hover:bg-white/10 light:hover:bg-[#E0DBCF] transition-colors shadow-sm min-h-[44px] cursor-pointer"
        >
          Fermer le menu d'urgence
        </button>

      </div>
    </div>
  );
};

export const TrustedContactConfirmPublicView: React.FC<{ token: string }> = ({ token }) => {
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [inviterName, setInviterName] = useState('Un proche');
  const [contactName, setContactName] = useState<string | null>(null);
  const [status, setStatus] = useState<'PENDING' | 'VERIFIED' | 'OPTED_OUT'>('PENDING');
  const [expired, setExpired] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);

    fetch(`/api/contacts/confirm?token=${encodeURIComponent(token)}&action=info`, {
      method: 'GET'
    })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (cancelled) return;
        if (!res.ok) {
          setError(data?.error || 'Ce lien de confirmation est invalide ou introuvable.');
          return;
        }
        if (data?.inviterName) setInviterName(data.inviterName);
        if (data?.contactName) setContactName(data.contactName);
        if (data?.status === 'VERIFIED' || data?.status === 'OPTED_OUT' || data?.status === 'PENDING') {
          setStatus(data.status);
        }
        setExpired(Boolean(data?.expired));
      })
      .catch(() => {
        if (!cancelled) {
          setError("Impossible de charger l'invitation. Vérifie ta connexion internet.");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [token]);

  const handleDecision = async (action: 'accept' | 'refuse' | 'withdraw') => {
    if (submitting) return;
    setSubmitting(true);
    setError(null);
    setFeedback(null);

    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (auth?.currentUser && typeof auth.currentUser.getIdToken === 'function') {
        try {
          const idToken = await auth.currentUser.getIdToken();
          if (idToken) {
            headers['Authorization'] = `Bearer ${idToken}`;
          }
        } catch {
          // Poursuite sans jeton si la session locale ne répond pas
        }
      }
      const res = await fetch('/api/contacts/confirm', {
        method: 'POST',
        headers,
        body: JSON.stringify({ token, action })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data?.error || 'Erreur lors de la validation de votre choix.');
        return;
      }
      if (data?.inviterName) setInviterName(data.inviterName);
      if (data?.status === 'VERIFIED' || data?.status === 'OPTED_OUT') {
        setStatus(data.status);
      }
      setFeedback(
        data?.message ||
          (data?.status === 'VERIFIED'
            ? 'Votre numéro est désormais confirmé comme contact de confiance AfriSOS.'
            : "Votre refus ou retrait a été enregistré. Vous ne recevrez aucun SMS d'alerte.")
      );
    } catch {
      setError('Erreur réseau. Veuillez réessayer.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      data-testid="trusted-contact-confirm-page"
      className="h-[100vh] h-[100dvh] min-h-[100vh] min-h-[100dvh] afrisos-dvh afrisos-ios-dvh afrisos-min-dvh afrisos-ios-min-dvh overflow-y-auto bg-[#0A0A0A] light:bg-[#FAF7F0] text-white light:text-[#171513] flex items-center justify-center p-4"
    >
      <div className="w-full max-w-md rounded-3xl bg-[#141414] light:bg-white border border-white/10 light:border-[#E5E0D5] p-6 shadow-2xl space-y-5">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-[#D4AF37]/15 border border-[#D4AF37]/40 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-6 h-6 text-[#D4AF37]" />
          </div>
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#D4AF37] light:text-[#8A6A12]">
              AfriSOS • Cercle de confiance
            </p>
            <h1 className="text-base font-black text-white light:text-[#171513]">
              Confirmation de contact d'urgence
            </h1>
          </div>
        </div>

        {loading ? (
          <div className="py-6 text-center text-xs text-gray-400 light:text-[#4A4540]">
            Vérification du lien d'invitation...
          </div>
        ) : error ? (
          <div
            data-testid="confirm-contact-error"
            className="p-4 rounded-2xl bg-red-500/10 light:bg-red-50 border border-red-500/30 light:border-red-400 text-red-300 light:text-red-900 text-xs font-semibold"
          >
            {error}
          </div>
        ) : (
          <div className="space-y-4">
            <div className="p-4 rounded-2xl bg-black/40 light:bg-[#F6F1E6] border border-white/10 light:border-[#E5E0D5] space-y-2">
              <p
                data-testid="confirm-contact-headline"
                className="text-sm font-bold text-white light:text-[#171513] leading-snug"
              >
                {inviterName} souhaite t'ajouter comme contact de confiance AfriSOS
              </p>
              {contactName && (
                <p className="text-xs text-gray-400 light:text-[#4A4540]">
                  Contact concerné : <strong className="text-gray-200 light:text-[#171513]">{contactName}</strong>
                </p>
              )}
              <p className="text-xs text-gray-400 light:text-[#4A4540] leading-relaxed">
                En acceptant, tu pourras être prévenu(e) uniquement si {inviterName} déclenche une alerte SOS d'urgence. Tu peux refuser ou te retirer à tout moment.
              </p>
            </div>

            {feedback && (
              <div
                data-testid="confirm-contact-feedback"
                className={`p-3 rounded-xl text-xs font-bold border ${
                  status === 'VERIFIED'
                    ? 'bg-emerald-500/15 light:bg-emerald-50 border-emerald-500/40 light:border-emerald-600 text-emerald-300 light:text-emerald-900'
                    : 'bg-amber-500/15 light:bg-amber-50 border-amber-500/40 light:border-amber-400 text-amber-300 light:text-amber-900'
                }`}
              >
                {feedback}
              </div>
            )}

            {expired && status === 'PENDING' ? (
              <div
                data-testid="confirm-contact-expired"
                className="p-3.5 rounded-2xl bg-amber-500/10 light:bg-amber-50 border border-amber-500/30 light:border-amber-400 text-amber-300 light:text-amber-900 text-xs font-semibold"
              >
                Ce lien de confirmation a expiré (validité 48h). Demande à {inviterName} de te renvoyer une invitation.
              </div>
            ) : status === 'PENDING' ? (
              <div className="grid grid-cols-2 gap-3 pt-1">
                <button
                  type="button"
                  data-testid="confirm-contact-accept-btn"
                  disabled={submitting}
                  onClick={() => handleDecision('accept')}
                  className="py-3 px-4 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs transition-all cursor-pointer disabled:opacity-50"
                >
                  J'accepte
                </button>
                <button
                  type="button"
                  data-testid="confirm-contact-refuse-btn"
                  disabled={submitting}
                  onClick={() => handleDecision('refuse')}
                  className="py-3 px-4 rounded-2xl bg-red-600/20 light:bg-red-50 hover:bg-red-600/30 border border-red-500/40 light:border-red-500 text-red-300 light:text-red-800 font-black text-xs transition-all cursor-pointer disabled:opacity-50"
                >
                  Je refuse
                </button>
              </div>
            ) : status === 'VERIFIED' ? (
              <div className="space-y-3">
                <div className="p-3.5 rounded-2xl bg-emerald-500/10 light:bg-emerald-50 border border-emerald-500/30 light:border-emerald-600 text-emerald-300 light:text-emerald-900 text-xs font-semibold flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>Statut actuel : Vérifié. Tu fais partie du Cercle de confiance de {inviterName}.</span>
                </div>
                <button
                  type="button"
                  data-testid="confirm-contact-withdraw-btn"
                  disabled={submitting}
                  onClick={() => handleDecision('withdraw')}
                  className="w-full py-2.5 px-4 rounded-2xl bg-red-600/15 light:bg-red-50 hover:bg-red-600/25 border border-red-500/30 light:border-red-500 text-red-300 light:text-red-800 font-bold text-xs transition-all cursor-pointer disabled:opacity-50"
                >
                  Me retirer du cercle de confiance
                </button>
              </div>
            ) : (
              <div
                data-testid="confirm-contact-opted-out"
                className="p-3.5 rounded-2xl bg-red-500/10 light:bg-red-50 border border-red-500/30 light:border-red-400 text-red-300 light:text-red-900 text-xs font-semibold"
              >
                Statut actuel : Refusé / Retiré. Tu ne recevras aucun SMS d'alerte SOS pour ce contact.
              </div>
            )}
          </div>
        )}

        <button
          type="button"
          data-testid="confirm-contact-back-btn"
          onClick={() => { window.location.assign('/'); }}
          className="w-full py-3 px-4 rounded-2xl bg-[#D4AF37] hover:bg-[#c29f2f] text-black font-black text-xs transition-all cursor-pointer"
        >
          ← Retour à AfriSOS
        </button>
      </div>
    </div>
  );
};

