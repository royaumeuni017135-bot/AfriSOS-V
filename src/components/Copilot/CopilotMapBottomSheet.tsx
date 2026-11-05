import React, { useState, useEffect, useRef } from 'react';
import { 
  Bot, 
  Sparkles, 
  MapPin, 
  Navigation, 
  AlertTriangle, 
  ShieldCheck, 
  RefreshCw, 
  X, 
  Send, 
  AlertCircle, 
  Route, 
  Compass, 
  Loader2,
  ChevronUp,
  ChevronDown
} from 'lucide-react';
import { 
  Incident, 
  Alert, 
  CityPreset, 
  ProtectedTrip, 
  GeographicPoint,
  CopilotMessage, 
  CopilotAction, 
  CopilotConfidenceLevel,
  SentinelleUser 
} from '../../types';
import { CopilotService } from '../../services/CopilotService';
import { LocationService, PositionResult } from '../../services/LocationService';
import { ProtectedTripRepository } from '../../repositories/ProtectedTripRepository';
import { TripDecisionService } from '../../services/TripDecisionService';
import { calculateDistanceMeters } from '../../services/IntelligenceService';
import { RaphaelProgressService } from '../../services/RaphaelProgressService';

const COPILOT_STORAGE_KEY = 'afrisos_copilot_messages_v2';

interface CopilotMapBottomSheetProps {
  isOpen: boolean;
  onClose: () => void;
  selectedCity: CityPreset;
  currentUser?: SentinelleUser | null;
  userLocation?: [number, number] | null;
  incidents: Incident[];
  alerts: Alert[];
  onFocusLocation?: (lat: number, lng: number, zoom?: number) => void;
  onFocusTrip?: (tripInfo: { destination: GeographicPoint; origin?: GeographicPoint }) => void;
  onSelectIncident?: (incident: Incident) => void;
  onNavigateToTripProtection?: () => void;
  onRecalculateRoute?: () => void;
}

export const CopilotMapBottomSheet: React.FC<CopilotMapBottomSheetProps> = ({
  isOpen,
  onClose,
  selectedCity,
  currentUser,
  userLocation,
  incidents,
  alerts,
  onFocusLocation,
  onFocusTrip,
  onSelectIncident,
  onNavigateToTripProtection,
  onRecalculateRoute
}) => {
  const [messages, setMessages] = useState<CopilotMessage[]>([]);
  const [inputText, setInputText] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [activeTrip, setActiveTrip] = useState<ProtectedTrip | null>(null);
  const [resolvedPosition, setResolvedPosition] = useState<PositionResult | null>(null);
  const [isLocating, setIsLocating] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const chatScrollRef = useRef<HTMLDivElement>(null);
  const bottomSheetRef = useRef<HTMLDivElement>(null);

  // Hide bottom nav while CopilotMapBottomSheet is open
  useEffect(() => {
    if (isOpen) {
      window.dispatchEvent(new CustomEvent('afrisos:popup-toggle', { detail: { isOpen: true } }));
      return () => {
        window.dispatchEvent(new CustomEvent('afrisos:popup-toggle', { detail: { isOpen: false } }));
      };
    }
  }, [isOpen]);

  // Sync active trip & unified history on mount & open
  useEffect(() => {
    if (isOpen) {
      const trip = ProtectedTripRepository.getActiveTrip();
      setActiveTrip(trip);
      
      const userId = currentUser?.id || 'guest';
      const key = `${COPILOT_STORAGE_KEY}_${userId}_${selectedCity.id}`;
      let saved = localStorage.getItem(key);
      if (!saved) {
        const oldKey = `${COPILOT_STORAGE_KEY}_${selectedCity.id}`;
        saved = localStorage.getItem(oldKey);
        if (saved) {
          localStorage.setItem(key, saved);
          localStorage.removeItem(oldKey);
        }
      }
      if (saved) {
        try {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed) && parsed.length > 0) {
            const sanitized = parsed.map((m: any) => ({
              ...m,
              text: typeof m.text === 'string'
                ? m.text.replace(/AfriSOS Copilot 2\.0/gi, 'Raphaël')
                        .replace(/AfriSOS Copilot/gi, 'Raphaël')
                        .replace(/Copilot 2\.0/gi, 'Raphaël')
                : m.text
            }));
            setMessages(sanitized);
            return;
          }
        } catch {
          // ignore
        }
      }

      const welcomeText = trip 
        ? `Bonjour. Je suis **Raphaël**, votre copilote intelligent AfriSOS.\n\n🛡️ **Trajet actif détecté vers :** ${trip.destination.name}\nStatut : **${trip.status}**\n\nQue souhaitez-vous vérifier sur votre itinéraire ?`
        : `Bonjour ! Je suis **Raphaël**, votre copilote intelligent de sécurité territoriale pour **${selectedCity.name}**.\n\nEn quoi puis-je vous orienter aujourd'hui ?`;
      
      const welcomeMsg: CopilotMessage = {
        id: `welcome_${Date.now()}`,
        sender: 'copilot',
        text: welcomeText,
        timestamp: new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }),
        sourceType: 'SYSTEM_ANALYSIS',
        confidenceLevel: 'HIGH'
      };
      setMessages([welcomeMsg]);
      localStorage.setItem(key, JSON.stringify([welcomeMsg]));
    }
  }, [isOpen, selectedCity.id, currentUser?.id]);

  // Save conversation state when messages change
  useEffect(() => {
    if (isOpen && messages.length > 0) {
      try {
        const userId = currentUser?.id || 'guest';
        const key = `${COPILOT_STORAGE_KEY}_${userId}_${selectedCity.id}`;
        localStorage.setItem(key, JSON.stringify(messages));
      } catch {
        // ignore
      }
    }
  }, [messages, isOpen, selectedCity.id, currentUser?.id]);

  // Auto-scroll on new messages
  useEffect(() => {
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [messages, isLoading]);

  if (!isOpen) return null;

  // Helper to obtain fresh GPS position without continuous background tracking
  const getOnDemandPosition = async (): Promise<PositionResult | null> => {
    if (resolvedPosition) {
      return resolvedPosition;
    }
    if (userLocation) {
      const p: PositionResult = {
        lat: userLocation[0],
        lng: userLocation[1],
        accuracy: 10,
        locationAvailable: true,
        addressName: selectedCity.name,
        status: 'AUTHORIZED'
      };
      setResolvedPosition(p);
      return p;
    }
    setIsLocating(true);
    try {
      const fresh = await LocationService.getCurrentPosition(selectedCity);
      setResolvedPosition(fresh);
      return fresh;
    } catch {
      return null;
    } finally {
      setIsLocating(false);
    }
  };

  // Execute a Copilot query and append results
  const handleRunQuery = async (queryText: string, isQuickAction: boolean = false) => {
    if (!queryText.trim() || isLoading) return;

    const userMsg: CopilotMessage = {
      id: `user_${Date.now()}`,
      sender: 'user',
      text: queryText.trim(),
      timestamp: new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
    };

    setMessages(prev => [...prev, userMsg]);
    if (!isQuickAction) {
      setInputText('');
    }
    setIsLoading(true);

    try {
      const gpsPos = await getOnDemandPosition();
      const response = await CopilotService.query({
        prompt: queryText,
        selectedCity,
        conversationHistory: [...messages, userMsg],
        currentGps: gpsPos || undefined,
        userTrustScore: currentUser?.trustScore || 80,
        userRole: currentUser?.role || 'CITOYEN'
      });

      setMessages(prev => [...prev, response.message]);

      // Award XP via RaphaelProgressService
      try {
        const isSafetyQuery = queryText.toLowerCase().includes('danger') || 
                              queryText.toLowerCase().includes('sécurité') || 
                              queryText.toLowerCase().includes('risque') || 
                              queryText.toLowerCase().includes('accident') || 
                              queryText.toLowerCase().includes('itinéraire') || 
                              queryText.toLowerCase().includes('route');
        if (isSafetyQuery) {
          await RaphaelProgressService.triggerSafetyAction();
        } else {
          await RaphaelProgressService.triggerConversationUse();
        }
      } catch (xpErr) {
        console.warn('XP award failed', xpErr);
      }
    } catch {
      const errorMsg: CopilotMessage = {
        id: `err_${Date.now()}`,
        sender: 'copilot',
        text: "Le service Copilote n'a pas pu traiter cette demande instantanément. Veuillez vérifier votre connexion ou réessayer.",
        timestamp: new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }),
        sourceType: 'SYSTEM_ANALYSIS',
        confidenceLevel: 'UNVERIFIED'
      };
      setMessages(prev => [...prev, errorMsg]);
    } finally {
      setIsLoading(false);
    }
  };

  // --- SPECIFIC QUICK ACTIONS ---

  // 1. « Où suis-je ? »
  const handleQuickActionWhereAmI = async () => {
    setIsLoading(true);
    try {
      const gps = await getOnDemandPosition();
      if (!gps || !gps.locationAvailable) {
        const msg: CopilotMessage = {
          id: `where_${Date.now()}`,
          sender: 'copilot',
          text: `📍 **Localisation GPS non accessible :**\nJe ne parviens pas à obtenir vos coordonnées précises. Assurez-vous d'avoir accordé l'accès à la géolocalisation dans votre navigateur.\n\nVous êtes actuellement centré sur la métropole de **${selectedCity.name}**.`,
          timestamp: new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }),
          sourceType: 'SYSTEM_ANALYSIS',
          confidenceLevel: 'INSUFFICIENT_DATA'
        };
        setMessages(prev => [...prev, { id: `u_${Date.now()}`, sender: 'user', text: '📍 Où suis-je ?', timestamp: msg.timestamp }, msg]);
        return;
      }

      // Calculate nearest incidents within 3.5 km
      const nearby = incidents.filter(i => {
        const d = calculateDistanceMeters(gps.lat, gps.lng, i.location.lat, i.location.lng);
        return d <= 3500;
      });

      let text = `📍 **Votre position actuelle :**\n- **Coordonnées :** ${gps.lat.toFixed(4)}° N, ${Math.abs(gps.lng).toFixed(4)}° W\n- **Zone :** ${selectedCity.name}\n- **Précision GPS :** ~${Math.round(gps.accuracy || 15)} mètres\n\n`;
      if (nearby.length > 0) {
        text += `⚠️ **${nearby.length} incident(s) à moins de 3,5 km :**\n` +
          nearby.map(i => {
            const distKm = (calculateDistanceMeters(gps.lat, gps.lng, i.location.lat, i.location.lng) / 1000).toFixed(1);
            return `• **${i.title}** (${i.location.addressName}) à ~${distKm} km`;
          }).join('\n');
      } else {
        text += `🟢 **Périmètre immédiat dégagé :** Aucun incident signalé dans un rayon de 3,5 km autour de vous.`;
      }

      const copMsg: CopilotMessage = {
        id: `where_${Date.now()}`,
        sender: 'copilot',
        text,
        timestamp: new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }),
        sourceType: 'REAL_DATA',
        confidenceLevel: 'HIGH',
        actions: [
          {
            label: '📍 Recentrer la carte sur ma position',
            actionType: 'NAVIGATE_MAP',
            payload: `${gps.lat},${gps.lng}`
          }
        ]
      };

      setMessages(prev => [...prev, { id: `u_${Date.now()}`, sender: 'user', text: '📍 Où suis-je ?', timestamp: copMsg.timestamp }, copMsg]);
      if (onFocusLocation) {
        onFocusLocation(gps.lat, gps.lng, 15);
      }
    } finally {
      setIsLoading(false);
    }
  };

  // 2. « Mon trajet »
  const handleQuickActionMyTrip = () => {
    const trip = ProtectedTripRepository.getActiveTrip();
    setActiveTrip(trip);
    const time = new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });

    if (!trip) {
      const msg: CopilotMessage = {
        id: `trip_${Date.now()}`,
        sender: 'copilot',
        text: `🚗 **Aucun trajet protégé actif en cours.**\n\nVous pouvez lancer un trajet protégé à tout moment pour que le Copilote surveille en continu votre corridor de déplacement contre les blocages, inondations et agressions.`,
        timestamp: time,
        sourceType: 'SYSTEM_ANALYSIS',
        confidenceLevel: 'HIGH',
        actions: onNavigateToTripProtection ? [
          { label: '🛡️ Démarrer un trajet protégé', actionType: 'NAVIGATE_MAP' }
        ] : undefined
      };
      setMessages(prev => [...prev, { id: `u_${Date.now()}`, sender: 'user', text: '🚗 Mon trajet', timestamp: time }, msg]);
      return;
    }

    const impactsCount = trip.activeImpacts?.length || 0;
    const msg: CopilotMessage = {
      id: `trip_${Date.now()}`,
      sender: 'copilot',
      text: `🚗 **Détails de votre trajet protégé :**\n\n- **Départ :** ${trip.origin.name}\n- **Destination :** ${trip.destination.name}\n- **Distance :** ${trip.distanceKm} km (~${trip.estimatedMinutes} min)\n- **Statut de protection :** **${trip.status}**\n- **Perturbations sur le tracé :** ${impactsCount > 0 ? `⚠️ ${impactsCount} perturbation(s)` : '🟢 Aucune perturbation'}`,
      timestamp: time,
      sourceType: 'REAL_DATA',
      confidenceLevel: 'HIGH',
      actions: [
        { 
          label: '🗺️ Voir le tracé sur la carte', 
          actionType: 'NAVIGATE_MAP',
          payload: {
            type: 'TRIP',
            destination: {
              name: trip.destination.name,
              lat: trip.destination.lat,
              lng: trip.destination.lng
            },
            origin: {
              name: trip.origin.name,
              lat: trip.origin.lat,
              lng: trip.origin.lng
            }
          }
        },
        { label: '🚨 Consulter les alertes', actionType: 'NAVIGATE_ALERTS' }
      ]
    };
    setMessages(prev => [...prev, { id: `u_${Date.now()}`, sender: 'user', text: '🚗 Mon trajet', timestamp: time }, msg]);
  };

  // 3. « Que se passe-t-il sur mon trajet ? »
  const handleQuickActionWhatsOnMyTrip = () => {
    const trip = ProtectedTripRepository.getActiveTrip();
    setActiveTrip(trip);
    const time = new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });

    if (!trip) {
      const msg: CopilotMessage = {
        id: `what_${Date.now()}`,
        sender: 'copilot',
        text: `⚠️ **Aucun trajet actif n'a été défini.**\n\nPour analyser les événements sur votre parcours, démarrez d'abord un trajet protégé ou indiquez votre itinéraire.`,
        timestamp: time,
        sourceType: 'SYSTEM_ANALYSIS',
        confidenceLevel: 'HIGH'
      };
      setMessages(prev => [...prev, { id: `u_${Date.now()}`, sender: 'user', text: '⚠️ Que se passe-t-il sur mon trajet ?', timestamp: time }, msg]);
      return;
    }

    const impacts = trip.activeImpacts || [];
    let text = `⚠️ **État du corridor : ${trip.origin.name} ➔ ${trip.destination.name}**\n\n`;
    if (impacts.length === 0) {
      text += `🟢 **Voie libre :** Aucun incident ni alerte active ne croise votre tracé actuellement.\nLe corridor reste qualifié **${trip.status}**.`;
    } else {
      text += `🚨 **${impacts.length} événement(s) impactant votre itinéraire :**\n` +
        impacts.map(imp => `• [${imp.level.toUpperCase()}] **${imp.title}** (${imp.locationName}) à ~${imp.distanceKmToRoute}km (+${imp.estimatedDelayMinutes} min)`).join('\n') +
        `\n\n💡 *Conseil :* Restez vigilant ou privilégiez un contournement.`;
    }

    const msg: CopilotMessage = {
      id: `what_${Date.now()}`,
      sender: 'copilot',
      text,
      timestamp: time,
      sourceType: 'REAL_DATA',
      confidenceLevel: 'HIGH',
      actions: [
        { label: '🗺️ Vérifier sur la carte', actionType: 'NAVIGATE_MAP' }
      ]
    };
    setMessages(prev => [...prev, { id: `u_${Date.now()}`, sender: 'user', text: '⚠️ Que se passe-t-il sur mon trajet ?', timestamp: time }, msg]);
  };

  // 4. « Analyse mon trajet »
  const handleQuickActionAnalyzeTrip = async () => {
    const trip = ProtectedTripRepository.getActiveTrip();
    const time = new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });

    if (!trip) {
      handleRunQuery("Analyse de sécurité générale des axes routiers à " + selectedCity.name, true);
      return;
    }

    setIsLoading(true);
    try {
      const analysis = await TripDecisionService.analyzeTrip(
        trip.origin,
        trip.destination,
        incidents
      );

      const totalImpacts = analysis.situationsOnRoute.length + analysis.situationsInCorridor.length;
      const msg: CopilotMessage = {
        id: `ana_${Date.now()}`,
        sender: 'copilot',
        text: `🔍 **Audit de Sécurité du Trajet (${trip.origin.name} ➔ ${trip.destination.name}) :**\n\n` +
          `- **État décisionnel :** **${analysis.stateLabel || analysis.state}**\n` +
          `- **Indice de corridor :** ${analysis.routeIndex}/100 (Confiance : ${analysis.confidenceScore}%)\n` +
          `- **Perturbations détectées :** ${totalImpacts}\n` +
          `- **Distance & Durée :** ${analysis.distanceKm} km (~${analysis.estimatedMinutes} min)\n` +
          `- **Recommandation :** ${analysis.recommendation}\n\n` +
          `*Détails :* ${analysis.stateDescription}`,
        timestamp: time,
        sourceType: 'REAL_DATA',
        confidenceLevel: 'HIGH',
        actions: [
          { label: '🗺️ Voir les points sur la carte', actionType: 'NAVIGATE_MAP' },
          { label: '🚨 Voir les alertes', actionType: 'NAVIGATE_ALERTS' }
        ]
      };

      setMessages(prev => [...prev, { id: `u_${Date.now()}`, sender: 'user', text: '🔍 Analyse mon trajet', timestamp: time }, msg]);
    } catch {
      handleRunQuery("Analyse de sécurité de mon trajet", true);
    } finally {
      setIsLoading(false);
    }
  };

  // 5. « Voir les incidents »
  const handleQuickActionViewIncidents = () => {
    const cityIncidents = incidents.filter(
      i => i.location.city.toLowerCase() === selectedCity.name.toLowerCase()
    );
    const time = new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });

    if (cityIncidents.length === 0) {
      const msg: CopilotMessage = {
        id: `inc_${Date.now()}`,
        sender: 'copilot',
        text: `🚨 **Incidents actifs à ${selectedCity.name} :**\n\nAucun incident n'est actuellement signalé comme actif dans la zone métropolitaine.`,
        timestamp: time,
        sourceType: 'REAL_DATA',
        confidenceLevel: 'HIGH'
      };
      setMessages(prev => [...prev, { id: `u_${Date.now()}`, sender: 'user', text: '🚨 Voir les incidents', timestamp: time }, msg]);
      return;
    }

    const top5 = cityIncidents.slice(0, 5);
    const msg: CopilotMessage = {
      id: `inc_${Date.now()}`,
      sender: 'copilot',
      text: `🚨 **${cityIncidents.length} incident(s) répertorié(s) à ${selectedCity.name} :**\n\n` +
        top5.map((i, idx) => `**${idx + 1}. ${i.title}** (${i.location.addressName})\n   Type : *${i.type}* | Sévérité : *${i.severity.toUpperCase()}* | Confirmations : ${i.confirmationsCount}`).join('\n\n') +
        (cityIncidents.length > 5 ? `\n\n*... et ${cityIncidents.length - 5} autre(s) incident(s) visibles sur la carte.*` : ''),
      timestamp: time,
      sourceType: 'REAL_DATA',
      confidenceLevel: 'HIGH',
      actions: [
        { label: '🗺️ Explorer tous les incidents sur la carte', actionType: 'NAVIGATE_MAP' }
      ]
    };

    setMessages(prev => [...prev, { id: `u_${Date.now()}`, sender: 'user', text: '🚨 Voir les incidents', timestamp: time }, msg]);
  };

  // 6. « Recalculer l'itinéraire »
  const handleQuickActionRecalculate = () => {
    const trip = ProtectedTripRepository.getActiveTrip();
    const time = new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });

    if (!trip) {
      const msg: CopilotMessage = {
        id: `recalc_${Date.now()}`,
        sender: 'copilot',
        text: `🔄 **Impossible de recalculer sans trajet actif.**\n\nVeuillez d'abord sélectionner une destination ou démarrer un trajet protégé.`,
        timestamp: time,
        sourceType: 'SYSTEM_ANALYSIS',
        confidenceLevel: 'HIGH'
      };
      setMessages(prev => [...prev, { id: `u_${Date.now()}`, sender: 'user', text: '🔄 Recalculer l\'itinéraire', timestamp: time }, msg]);
      return;
    }

    if (onRecalculateRoute) {
      onRecalculateRoute();
    }

    const msg: CopilotMessage = {
      id: `recalc_${Date.now()}`,
      sender: 'copilot',
      text: `🔄 **Recalcul de l'itinéraire en cours...**\n\nLe moteur d'intelligence territoriale évalue les voies alternatives pour contourner les points de friction connus vers **${trip.destination.name}**.`,
      timestamp: time,
      sourceType: 'REAL_DATA',
      confidenceLevel: 'HIGH',
      actions: [
        { 
          label: '🗺️ Voir le nouveau tracé sur la carte', 
          actionType: 'NAVIGATE_MAP',
          payload: {
            type: 'TRIP',
            destination: {
              name: trip.destination.name,
              lat: trip.destination.lat,
              lng: trip.destination.lng
            },
            origin: {
              name: trip.origin.name,
              lat: trip.origin.lat,
              lng: trip.origin.lng
            }
          }
        }
      ]
    };
    setMessages(prev => [...prev, { id: `u_${Date.now()}`, sender: 'user', text: '🔄 Recalculer l\'itinéraire', timestamp: time }, msg]);
  };

  // Handle action click inside messages
  const handleActionClick = (action: CopilotAction) => {
    if (action.actionType === 'NAVIGATE_MAP') {
      if (action.payload) {
        if (typeof action.payload === 'object' && action.payload.destination) {
          const dest = action.payload.destination;
          const orig = action.payload.origin;
          if (onFocusTrip) {
            onFocusTrip({ destination: dest, origin: orig });
          }
          if (onFocusLocation && typeof dest.lat === 'number' && typeof dest.lng === 'number' && !isNaN(dest.lat) && !isNaN(dest.lng)) {
            onFocusLocation(dest.lat, dest.lng, 15);
          }
          if (typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent('afrisos_focus_trip_on_map', {
              detail: { destination: dest, origin: orig }
            }));
          }
        } else if (typeof action.payload === 'string' && action.payload.includes(',')) {
          const [lat, lng] = action.payload.split(',').map(Number);
          if (!isNaN(lat) && !isNaN(lng) && onFocusLocation) {
            onFocusLocation(lat, lng, 16);
          }
        }
      } else {
        const currentTrip = ProtectedTripRepository.getActiveTrip();
        if (currentTrip?.destination) {
          if (onFocusTrip) {
            onFocusTrip({ destination: currentTrip.destination, origin: currentTrip.origin });
          }
          if (onFocusLocation && typeof currentTrip.destination.lat === 'number' && typeof currentTrip.destination.lng === 'number' && !isNaN(currentTrip.destination.lat) && !isNaN(currentTrip.destination.lng)) {
            onFocusLocation(currentTrip.destination.lat, currentTrip.destination.lng, 15);
          }
          if (typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent('afrisos_focus_trip_on_map', {
              detail: { destination: currentTrip.destination, origin: currentTrip.origin }
            }));
          }
        }
      }
      setIsExpanded(false);
      onClose();
    } else if (action.actionType === 'TRIGGER_SOS') {
      onClose();
    }
  };

  const renderConfidenceBadge = (level?: CopilotConfidenceLevel) => {
    switch (level) {
      case 'HIGH':
        return (
          <span className="inline-flex items-center gap-1 text-[9.5px] px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 font-mono font-bold">
            <CheckCircleIcon className="w-3 h-3" /> Données Certifiées
          </span>
        );
      case 'MODERATE':
        return (
          <span className="inline-flex items-center gap-1 text-[9.5px] px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-400 font-mono font-bold">
            <AlertTriangle className="w-3 h-3" /> Analyse Estimée
          </span>
        );
      case 'INSUFFICIENT_DATA':
      case 'UNVERIFIED':
      default:
        return (
          <span className="inline-flex items-center gap-1 text-[9.5px] px-2 py-0.5 rounded-full bg-gray-700/50 text-gray-300 font-mono">
            <AlertCircle className="w-3 h-3" /> Information Générale
          </span>
        );
    }
  };

  return (
    <div data-desktop-overlay="true" className="fixed inset-0 z-[600] pointer-events-none flex flex-col justify-end">
      {/* Light translucent backdrop overlay WITHOUT backdrop-blur, keeping map behind 100% visible */}
      <div 
        onClick={onClose}
        className="absolute inset-0 bg-black/10 dark:bg-black/25 pointer-events-auto transition-opacity animate-in fade-in"
      />

      {/* Android-First Bottom Sheet Container */}
      <div 
        ref={bottomSheetRef}
        className={`pointer-events-auto relative w-[96%] sm:w-[92%] max-w-2xl mx-auto rounded-t-3xl bg-[#0A0A0A]/95 light:bg-[#FAF8F5]/95 border-t-2 border-x border-[#D4AF37]/60 light:border-[#E5E0D5] text-[#171513] dark:text-white shadow-2xl flex flex-col transition-all duration-300 ease-out pb-safe ${
          isExpanded ? 'max-h-[82vh] sm:max-h-[75vh]' : 'max-h-[52vh] sm:max-h-[48vh]'
        }`}
      >
        {/* Interactive Drag Handle */}
        <div 
          onClick={() => setIsExpanded(prev => !prev)}
          className="pt-3 pb-2 flex justify-center items-center cursor-pointer group active:scale-95 transition-all min-h-[32px]"
          title={isExpanded ? "Réduire le panneau" : "Développer le panneau"}
        >
          <div className="w-12 h-1.5 rounded-full bg-gray-600 light:bg-gray-300 group-hover:bg-[#D4AF37] transition-colors" />
        </div>

        {/* Header with Title, Trip Status, Expand Toggle and Close Button */}
        <div className="px-4 py-3 border-b border-gray-800 light:border-[#E5E0D5] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#D4AF37]/20 border border-[#D4AF37]/40 flex items-center justify-center shrink-0">
              <Bot className="w-5.5 h-5.5 text-[#D4AF37] light:text-[#A98720]" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-extrabold text-sm text-[#D4AF37] light:text-[#A98720] tracking-wide font-mono">
                  Raphaël AI
                </span>
                <span className="text-[9px] px-1.5 py-0.5 rounded-md bg-emerald-500/15 text-emerald-400 font-mono font-bold border border-emerald-500/20">
                  Système de Sécurité Actif
                </span>
              </div>
              <p className="text-[11px] text-gray-400 light:text-[#7A746E] truncate mt-0.5">
                {activeTrip ? `Trajet actif : ${activeTrip.destination.name}` : `Zone : ${selectedCity.name}`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {activeTrip && (
              <span className={`text-[10px] px-2 py-0.5 rounded-full font-mono font-bold flex items-center gap-1 ${
                activeTrip.status === 'PROTECTED' ? 'bg-emerald-500/20 text-emerald-400' :
                activeTrip.status === 'WARNING' ? 'bg-amber-500/20 text-amber-400' :
                'bg-red-500/20 text-red-400'
              }`}>
                <ShieldCheck className="w-3 h-3" /> {activeTrip.status}
              </span>
            )}
            <button
              onClick={() => setIsExpanded(prev => !prev)}
              className="p-2 rounded-full hover:bg-white/10 light:hover:bg-black/5 text-gray-400 light:text-[#7A746E] active:scale-95 transition-all min-h-[44px] min-w-[44px] flex items-center justify-center cursor-pointer"
              title={isExpanded ? "Réduire la vue" : "Agrandir la vue"}
            >
              {isExpanded ? <ChevronDown className="w-5 h-5 text-[#D4AF37]" /> : <ChevronUp className="w-5 h-5 text-[#D4AF37]" />}
            </button>
            <button
              onClick={onClose}
              className="p-2 rounded-full hover:bg-white/10 light:hover:bg-black/5 text-gray-400 light:text-[#7A746E] active:scale-95 transition-all min-h-[44px] min-w-[44px] flex items-center justify-center cursor-pointer"
              title="Fermer le Copilote"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Centered Main Action Button - Premium, glowing, large target */}
        <div className="px-4 py-3 bg-[#0A0A0A]/50 light:bg-[#FAF8F5]/50 border-b border-gray-800/60 light:border-[#E5E0D5]/80 flex justify-center">
          <button
            onClick={handleQuickActionWhereAmI}
            disabled={isLoading || isLocating}
            className="w-full max-w-md py-3 px-6 rounded-2xl bg-gradient-to-r from-[#D4AF37] to-[#F3C649] text-black font-extrabold text-sm shadow-[0_4px_16px_rgba(212,175,55,0.3)] flex items-center justify-center gap-2.5 transition-all active:scale-95 disabled:opacity-50 cursor-pointer min-h-[48px]"
          >
            {isLocating || isLoading ? (
              <Loader2 className="w-5 h-5 animate-spin text-black" />
            ) : (
              <MapPin className="w-5 h-5 text-black" />
            )}
            <span>Analyser la Sécurité de ma Position</span>
          </button>
        </div>

        {/* Quick Action Chips Bar (Scrollable horizontally) */}
        <div className="px-3 py-2 bg-black/40 light:bg-[#F2EFE9] border-b border-gray-800/80 light:border-[#E5E0D5] overflow-x-auto scrollbar-none flex items-center gap-1.5">
          <button
            onClick={handleQuickActionWhereAmI}
            disabled={isLoading || isLocating}
            className="shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gray-900/90 light:bg-white border border-gray-800 light:border-[#D5CEBF] text-xs font-mono font-bold hover:border-[#D4AF37]/50 active:scale-95 transition-all cursor-pointer text-gray-100 light:text-[#171513]"
          >
            <MapPin className="w-3.5 h-3.5 text-[#D4AF37]" />
            <span>Où suis-je ?</span>
          </button>

          <button
            onClick={handleQuickActionMyTrip}
            disabled={isLoading}
            className="shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gray-900/90 light:bg-white border border-gray-800 light:border-[#D5CEBF] text-xs font-mono font-bold hover:border-[#D4AF37]/50 active:scale-95 transition-all cursor-pointer text-gray-100 light:text-[#171513]"
          >
            <Route className="w-3.5 h-3.5 text-blue-400" />
            <span>Mon trajet</span>
          </button>

          <button
            onClick={handleQuickActionWhatsOnMyTrip}
            disabled={isLoading}
            className="shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gray-900/90 light:bg-white border border-gray-800 light:border-[#D5CEBF] text-xs font-mono font-bold hover:border-[#D4AF37]/50 active:scale-95 transition-all cursor-pointer text-gray-100 light:text-[#171513]"
          >
            <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
            <span>Sur mon trajet</span>
          </button>

          <button
            onClick={handleQuickActionAnalyzeTrip}
            disabled={isLoading}
            className="shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gray-900/90 light:bg-white border border-gray-800 light:border-[#D5CEBF] text-xs font-mono font-bold hover:border-[#D4AF37]/50 active:scale-95 transition-all cursor-pointer text-gray-100 light:text-[#171513]"
          >
            <Sparkles className="w-3.5 h-3.5 text-purple-400" />
            <span>Analyse trajet</span>
          </button>

          <button
            onClick={handleQuickActionViewIncidents}
            disabled={isLoading}
            className="shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gray-900/90 light:bg-white border border-gray-800 light:border-[#D5CEBF] text-xs font-mono font-bold hover:border-[#D4AF37]/50 active:scale-95 transition-all cursor-pointer text-gray-100 light:text-[#171513]"
          >
            <AlertCircle className="w-3.5 h-3.5 text-red-400" />
            <span>Incidents</span>
          </button>

          <button
            onClick={handleQuickActionRecalculate}
            disabled={isLoading}
            className="shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gray-900/90 light:bg-white border border-gray-800 light:border-[#D5CEBF] text-xs font-mono font-bold hover:border-[#D4AF37]/50 active:scale-95 transition-all cursor-pointer text-gray-100 light:text-[#171513]"
          >
            <RefreshCw className="w-3.5 h-3.5 text-emerald-400" />
            <span>Recalculer</span>
          </button>
        </div>

        {/* Messages Scroll Area */}
        <div 
          ref={chatScrollRef}
          data-copilot-messages-container="true"
          className={`flex-1 overflow-y-auto overscroll-contain p-3.5 space-y-3.5 bg-[#050505] light:bg-[#FAF8F5] afrisos-keyboard-scroll-pad ${
            isExpanded ? 'max-h-[50vh] sm:max-h-[44vh] min-h-[220px]' : 'max-h-[210px] sm:max-h-[190px] min-h-[130px]'
          }`}
        >
          {messages.map((m) => {
            const isCopilot = m.sender === 'copilot';
            return (
              <div 
                key={m.id}
                className={`flex flex-col ${isCopilot ? 'items-start' : 'items-end'} space-y-1.5`}
              >
                {/* Meta header for Copilot message */}
                {isCopilot && (
                  <div className="flex items-center gap-2 px-1">
                    <span className="text-[10px] text-[#D4AF37] light:text-[#A98720] font-mono font-bold">
                      Raphaël AI
                    </span>
                    {renderConfidenceBadge(m.confidenceLevel)}
                    <span className="text-[9.5px] text-gray-500 light:text-gray-400">
                      {m.timestamp}
                    </span>
                  </div>
                )}

                {/* Message Bubble */}
                <div 
                  data-copilot-bubble="true"
                  className={`p-3.5 rounded-2xl text-xs sm:text-[13px] leading-relaxed max-w-[92%] sm:max-w-[85%] whitespace-pre-wrap ${
                    isCopilot
                      ? 'bg-[#0E0E0E] light:bg-white border border-[#2A2A2A] light:border-[#E5E0D5] text-gray-200 light:text-[#171513]'
                      : 'bg-[#D4AF37] text-black font-semibold self-end rounded-br-none'
                  }`}
                >
                  {m.text}

                  {/* Actions attached to message */}
                  {isCopilot && m.actions && m.actions.length > 0 && (
                    <div className="mt-3 pt-2.5 border-t border-[#222222] light:border-gray-200 flex flex-wrap gap-1.5">
                      {m.actions.map((act, i) => (
                        <button
                          key={i}
                          onClick={() => handleActionClick(act)}
                          className="flex items-center gap-1 px-3 py-2 rounded-xl bg-[#1A1A1A] light:bg-[#FAF8F5] border border-[#59481A] light:border-[#D5CEBF] text-[#D4AF37] light:text-[#8C6D14] text-[11px] font-mono font-bold hover:bg-[#241E0C] cursor-pointer min-h-[44px]"
                        >
                          <span>{act.label}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            );
          })}

          {/* Loading Indicator */}
          {isLoading && (
            <div className="flex items-center gap-2 p-3.5 rounded-2xl bg-[#0E0E0E] light:bg-white border border-[#2A2A2A] light:border-[#E5E0D5] text-xs text-gray-400 w-fit">
              <Loader2 className="w-4.5 h-4.5 text-[#D4AF37] animate-spin shrink-0" />
              <span>Analyse territoriale en cours...</span>
            </div>
          )}
        </div>

        {/* Input Bar */}
        <div className="p-3 border-t border-gray-800 light:border-[#E5E0D5] bg-black/60 light:bg-[#FAF8F5]/90 afrisos-composer">
          <form 
            onSubmit={(e) => {
              e.preventDefault();
              handleRunQuery(inputText);
            }}
            className="flex items-center gap-2"
          >
            <input
              type="text"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder="Ex: Situation vers Marcory, axes bloqués..."
              disabled={isLoading}
              className="flex-1 px-3.5 py-2.5 rounded-2xl bg-gray-900/90 light:bg-white border border-gray-800 light:border-[#D5CEBF] text-xs sm:text-sm text-[#171513] dark:text-white placeholder-gray-500 light:placeholder-[#9C948A] focus:outline-none focus:border-[#D4AF37] min-h-[44px]"
            />
            <button
              type="submit"
              disabled={!inputText.trim() || isLoading}
              className="min-h-[44px] min-w-[44px] px-3.5 rounded-2xl bg-[#D4AF37] hover:bg-[#C5A028] disabled:opacity-40 text-black font-bold flex items-center justify-center shadow-lg active:scale-95 transition-all cursor-pointer shrink-0"
              title="Envoyer la question"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};

// Helper check icon
function CheckCircleIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" {...props}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
    </svg>
  );
}
