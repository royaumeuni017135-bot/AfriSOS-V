import { 
  Incident, 
  Alert, 
  CityPreset, 
  CopilotMessage, 
  CopilotSourceType, 
  CopilotConfidenceLevel, 
  CopilotAction 
} from '../types';
import { IncidentRepository } from '../repositories/IncidentRepository';
import { AlertRepository } from '../repositories/AlertRepository';
import { ProtectedTripRepository } from '../repositories/ProtectedTripRepository';
import { ModuleRegistryRepository } from '../repositories/ModuleRegistryRepository';
import { calculateGeneralRisk, GeneralRiskAnalysis, calculateDistanceMeters } from './IntelligenceService';
import { LocationService, PositionResult } from './LocationService';
import { auth } from '../config/firebase';

const COPILOT_GUEST_ID_KEY = 'afrisos_copilot_guest_id';
const COPILOT_SESSION_ID_KEY = 'afrisos_copilot_session_id';
const COPILOT_LAST_ACTIVE_KEY = 'afrisos_copilot_last_active_at';

export interface CopilotQueryContext {
  prompt: string;
  selectedCity: CityPreset;
  conversationHistory: CopilotMessage[];
  currentGps?: PositionResult;
  userTrustScore?: number;
  userRole?: string;
  userName?: string;
  userProfile?: {
    firstName?: string;
    displayName?: string;
    publicPseudo?: string;
    city?: string;
    tone?: string;
  };
  unlockedSkills?: Record<string, boolean>;
  imageBase64?: string;
  imageMimeType?: string;
  liveMode?: boolean;
  signal?: AbortSignal;
  /** interne : une seule relance automatique si le serveur n'a pas réussi à répondre */
  _retried?: boolean;
}

export interface CopilotResponseResult {
  message: CopilotMessage;
  useLocalEngine: boolean;
  userMessageId?: string;
  assistantMessageId?: string;
  /** Questions restantes aujourd'hui (gratuites + bonus), si le serveur l'indique */
  quotaRemaining?: number;
}

export class CopilotService {
  /**
   * Identifiant invité stable stocké localement.
   */
  public static getGuestId(): string {
    if (typeof window === 'undefined') return 'guest_ssr';
    try {
      let guestId = localStorage.getItem(COPILOT_GUEST_ID_KEY);
      if (!guestId) {
        guestId = `guest_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
        localStorage.setItem(COPILOT_GUEST_ID_KEY, guestId);
      }
      return guestId;
    } catch {
      return 'guest_fallback';
    }
  }

  /**
   * Identifiant de session (renouvelé après 24h d'inactivité).
   */
  public static getSessionId(): string {
    if (typeof window === 'undefined') return 'sess_ssr';
    try {
      const now = Date.now();
      const lastActiveStr = localStorage.getItem(COPILOT_LAST_ACTIVE_KEY);
      const existingSessionId = localStorage.getItem(COPILOT_SESSION_ID_KEY);
      const TWENTY_FOUR_HOURS = 24 * 60 * 60 * 1000;

      let sessionId = existingSessionId;
      if (!sessionId || !lastActiveStr || (now - parseInt(lastActiveStr, 10)) > TWENTY_FOUR_HOURS) {
        sessionId = `sess_${now}_${Math.random().toString(36).substring(2, 9)}`;
        localStorage.setItem(COPILOT_SESSION_ID_KEY, sessionId);
      }

      localStorage.setItem(COPILOT_LAST_ACTIVE_KEY, now.toString());
      return sessionId;
    } catch {
      return `sess_${Date.now()}`;
    }
  }

  /**
   * Helper pour détecter si le message correspond à une urgence vitale claire ou détresse réelle.
   */
  public static isEmergencyPrompt(rawPrompt: string): boolean {
    const p = rawPrompt
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/['’]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    return (
      p.includes('agression') ||
      p.includes('agresse') ||
      p.includes('braquage') ||
      p.includes('braque') ||
      p.includes('on m attaque') ||
      p.includes('il m attaque') ||
      p.includes('suis en danger') ||
      p.includes('est en danger') ||
      p.includes('blesse') ||
      p.includes('secours') ||
      p.includes('urgence vitale') ||
      p.includes('au secours') ||
      p.includes('a l aide') ||
      p.includes('il y a le feu') ||
      p.includes('la maison brule') ||
      p.includes('incendie') ||
      p.includes('j ai eu un accident') ||
      p.includes('victime d un accident') ||
      p.includes('accident devant') ||
      p.includes('accident grave') ||
      p.includes('on me suit') ||
      p.includes('quelqu un me suit') ||
      p.includes('on me poursuit') ||
      p.includes('inondation') ||
      p.includes(' est inonde') ||
      p.includes('l eau monte') ||
      p.includes('kidnapping') ||
      p.includes('enlever') ||
      p.includes('vol a main armee') ||
      p.includes('je saigne') ||
      p.includes('va mourir') ||
      p.includes('je veux mourir') ||
      p.includes('envie de mourir') ||
      p.includes('me suicider') ||
      p.includes('suicide') ||
      p.includes('mettre fin a mes jours')
    );
  }

  /**
   * Helper pour détecter si le message est une salutation simple (< 4 mots, soit 1 à 3 mots, sans termes de sécurité).
   */
  public static isSimpleGreeting(rawPrompt: string): boolean {
    if (!rawPrompt || typeof rawPrompt !== 'string') return false;
    const normalized = rawPrompt
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^\w\s']/g, ' ')
      .trim();

    const words = normalized.split(/\s+/).filter(Boolean);
    if (words.length < 1 || words.length > 3) return false;

    // Mots de sécurité / incident / urgence / territoire à exclure strictement
    const securityWords = [
      'incident', 'danger', 'alerte', 'route', 'sos', 'accident', 'quartier',
      'securite', 'risque', 'police', 'secours', 'urgence', 'pompier',
      'feu', 'arme', 'vol', 'agress', 'bless', 'braqu', 'inond', 'meurtre',
      'trajet', 'circulation', 'bouchon', 'embouteillage', 'sentinelle', 'mourir', 'suicide'
    ];
    if (securityWords.some(w => normalized.includes(w))) {
      return false;
    }

    // Termes de salutations / politesse simples
    const greetingTerms = [
      'bonjour', 'bonsoir', 'salut', 'coucou', 'hello', 'merci',
      'ca va', 'comment vas tu', 'comment ca va', 'tu vas bien', 'hi'
    ];

    return greetingTerms.some(term => normalized.includes(term));
  }

  /**
   * Main query handler: Attempts server-side AI with grounding,
   * falls back seamlessly to the deterministic local intelligence engine.
   */
  static async query(context: CopilotQueryContext): Promise<CopilotResponseResult> {
    const { prompt, selectedCity, conversationHistory } = context;

    // 0. Court-circuit instantané pour les salutations simples (< 4 mots, 0 ms, sans lecture des dépôts ni fetch)
    if (!context.imageBase64 && this.isSimpleGreeting(prompt)) {
      const normalized = prompt.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
      let text = `Salut ! La forme ? Qu'est-ce qui t'amène de beau aujourd'hui ?`;

      if (normalized.includes('merci')) {
        text = `De rien ! Je suis toujours à ton écoute si tu as besoin d'aide ou d'une info. Prends soin de toi !`;
      } else if (normalized.includes('ca va') || normalized.includes('comment vas tu') || normalized.includes('tu vas bien')) {
        text = `Tranquille, ça baigne ! Et toi alors, la forme ? Ta journée se passe bien ?`;
      } else if (normalized.includes('bonsoir')) {
        text = `Bonsoir ! J'espère que ta journée s'est bien passée. Qu'est-ce qui t'amène de beau ?`;
      }

      const greetingMessage: CopilotMessage = {
        id: `copilot_greeting_${Date.now()}`,
        sender: 'copilot',
        text,
        timestamp: new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }),
        sourceType: undefined,
        confidenceLevel: undefined,
        suggestions: [
          `Quelles sont les alertes à ${selectedCity.name} ?`,
          "Y a-t-il des incidents en cours ?",
          "Comment signaler un incident ?"
        ],
        actions: []
      };

      return {
        message: greetingMessage,
        useLocalEngine: true
      };
    }

    const isOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;
    const isEmergency = this.isEmergencyPrompt(prompt);

    const mandatoryEmergencyText = `🚨 **CONSIGNES DE SÉCURITÉ IMMÉDIATE :**\n\n1. Mettez-vous immédiatement à l'abri dans un lieu fréquenté ou sécurisé.\n2. Ne tentez pas d'affronter directement une menace physique.\n3. **Déclenchez le bouton SOS** ci-dessous pour alerter vos proches et transmettre votre géolocalisation.\n\n📞 **Numéros d'urgence officiels immédiats (Côte d'Ivoire) :**\n- **Police Secours :** 170 / 110\n- **Sapeurs-Pompiers (GSPM) :** 180\n- **SAMU :** 185`;
    const mandatoryEmergencyActions: CopilotAction[] = [
      { label: '🚨 Déclencher SOS d\'Urgence', actionType: 'TRIGGER_SOS' },
      { label: '📞 Appeler Police Secours (170)', actionType: 'CALL_EMERGENCY', payload: 'tel:170' }
    ];

    // 1. Gather Real Territorial Ground Truth
    const allIncidents = IncidentRepository.getActive();
    const cityIncidents = allIncidents.filter(
      inc => inc.location.city.toLowerCase() === selectedCity.name.toLowerCase() && inc.intelligenceStatus !== 'EXPIRED'
    );
    const activeAlerts = AlertRepository.getActive().filter(
      alt => alt.status === 'ACTIVE' && alt.location.city.toLowerCase() === selectedCity.name.toLowerCase()
    );
    const generalRisk: GeneralRiskAnalysis = calculateGeneralRisk(cityIncidents);

    // Context summary for grounding
    const territorialContext = {
      city: selectedCity.name,
      riskScore: generalRisk.score,
      riskLabel: generalRisk.label,
      riskLevelKey: generalRisk.levelKey,
      activeIncidents: cityIncidents.map(i => ({
        id: i.id,
        type: i.type,
        title: i.title,
        address: i.location.addressName,
        district: i.location.district || '',
        severity: i.severity,
        confirmations: i.confirmationsCount,
        confidenceScore: i.confidenceScore || 50,
        createdAt: i.createdAt
      })),
      activeAlerts: activeAlerts.map(a => ({
        id: a.alertId,
        title: a.title,
        type: a.type,
        severity: a.severity,
        district: a.location.district || '',
        address: a.location.addressName,
        riskScore: a.riskScore
      })),
      interruptedRoutes: generalRisk.interruptedRoutes,
      dataTimestamp: new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
    };

    // 2. Try Server-Side Gemini API if online
    if (isOnline) {
      try {
        let idToken: string | undefined = undefined;
        try {
          if (auth && auth.currentUser) {
            idToken = await auth.currentUser.getIdToken();
          }
        } catch (tokenErr) {
          console.warn('[CopilotService] Firebase token retrieve error:', tokenErr);
        }

        const guestId = CopilotService.getGuestId();
        const sessionId = CopilotService.getSessionId();
        // Optimisation du temps de réponse : limiter strictement aux 6 derniers messages
        const last6History = (conversationHistory || []).slice(-6);

        const headers: Record<string, string> = {
          'Content-Type': 'application/json'
        };
        if (idToken) {
          headers['Authorization'] = `Bearer ${idToken}`;
        }

        const disabledModulesList = Object.values(ModuleRegistryRepository.getModulesFromCache().modules)
          .filter(m => m.status === 'INACTIVE' || m.status === 'MAINTENANCE' || m.status === 'HIDDEN' || m.isCitizenVisible === false)
          .map(m => m.name);

        const res = await fetch('/api/copilot/query', {
          method: 'POST',
          headers,
          signal: context.signal,
          body: JSON.stringify({
            prompt,
            conversationHistory: last6History, // 6 derniers messages maximum pour réduire la latence
            territorialContext,
            userLocation: context.currentGps?.locationAvailable ? {
              lat: context.currentGps.lat,
              lng: context.currentGps.lng,
              accuracy: context.currentGps.accuracy,
              address: context.currentGps.addressName
            } : null,
            selectedCity,
            userName: context.userName || context.userProfile?.publicPseudo || '',
            userProfile: context.userProfile || {
              publicPseudo: context.userName || '',
              city: selectedCity?.name || 'Abidjan',
              tone: 'tutoiement'
            },
            unlockedSkills: context.unlockedSkills,
            disabledModules: disabledModulesList,
            imageBase64: context.imageBase64,
            imageMimeType: context.imageMimeType,
            liveMode: context.liveMode === true,
            guestId,
            sessionId
          })
        });

        if (res.status === 403) {
          const lockedData = await res.json().catch(() => null);
          if (lockedData?.code === 'SKILL_LOCKED') {
            return {
              message: {
                id: `copilot_${Date.now()}`,
                sender: 'copilot',
                text: lockedData.error || "Cette fonction n'est pas encore débloquée.",
                timestamp: new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
              } as CopilotMessage,
              useLocalEngine: false
            };
          }
        }

        if (res.ok) {
          const data = await res.json();
          // Le serveur n'a pas réussi à répondre à temps : on relance une fois, sans montrer l'échec
          if (data?.modelUsed === 'fallback_timeout' && !context._retried && !context.signal?.aborted) {
            return CopilotService.query({ ...context, _retried: true });
          }
          if (data.success && data.text) {
            let derivedActions = this.deriveSmartActions(prompt, cityIncidents, activeAlerts);
            let finalText = data.text;

            // Intégration prioritaire des actions typées Lot A validées par le serveur
            const serverActions = Array.isArray(data.actions) ? data.actions : [];
            const typedAppActions: CopilotAction[] = serverActions.map((va: any) => ({
              label: va.label || `Action ${va.id}`,
              actionType: va.id,
              action: va.id,
              variant: va.id === 'OPEN_SOS_MODAL' ? 'danger' : 'primary',
              payload: va.params
            }));

            if (typedAppActions.length > 0) {
              derivedActions = [...typedAppActions, ...derivedActions.filter(a => !typedAppActions.some(ta => (ta.actionType || ta.action) === (a.actionType || a.action)))];
            }

            // URGENCE CLAIRE : Garantit l'affichage absolu des consignes + numéros 170/180/185 + SOS
            if (isEmergency) {
              if (!finalText.includes('170') && !finalText.includes('CONSIGNES')) {
                finalText = `${mandatoryEmergencyText}\n\n💬 **Accompagnement de Raphaël :**\n${finalText}`;
              }
              if (!derivedActions.some(a => a.actionType === 'TRIGGER_SOS')) {
                derivedActions = [...mandatoryEmergencyActions, ...derivedActions];
              }
            }

            const isSecurityFact = Boolean(data.isSecurityFact || isEmergency);

            const aiMessage: CopilotMessage = {
              id: data.assistantMessageId || `copilot_${Date.now()}`,
              sender: 'copilot',
              text: finalText,
              timestamp: new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }),
              sourceType: isSecurityFact ? (isEmergency ? 'GENERAL_ADVICE' : (data.sourceType || 'SYSTEM_ANALYSIS')) : undefined,
              confidenceLevel: isSecurityFact ? (data.confidenceLevel || 'HIGH') : undefined,
              confidenceScore: isSecurityFact ? generalRisk.score : undefined,
              suggestions: this.generateSuggestions(prompt, selectedCity, cityIncidents, activeAlerts),
              actions: derivedActions,
              clientActions: serverActions,
              allowClientActions: data.allowClientActions !== false,
              territorialContext: {
                city: selectedCity.name,
                riskScore: generalRisk.score,
                riskLabel: generalRisk.label,
                incidentCount: cityIncidents.length,
                activeAlertsCount: activeAlerts.length,
                gpsAccuracy: context.currentGps?.accuracy || null,
                isOffline: false,
                dataTimestamp: territorialContext.dataTimestamp
              }
            };

            const remHeader = res.headers.get('x-raphael-remaining');
            return { 
              message: aiMessage, 
              quotaRemaining: remHeader !== null && remHeader !== '' ? Number(remHeader) : undefined,
              userMessageId: data.userMessageId,
              assistantMessageId: data.assistantMessageId,
              useLocalEngine: false 
            };
          }
        }
      } catch (err) {
        console.warn('[CopilotService] Backend call failed, using deterministic sovereign engine for emergency/fallback:', err);
      }
    }

    // 3. Deterministic Sovereign Engine (100% Zero Hallucination Local Fallback)
    const localAnswer = this.evaluateLocalDeterministic(
      prompt,
      selectedCity,
      cityIncidents,
      activeAlerts,
      generalRisk,
      context.currentGps,
      conversationHistory,
      !isOnline,
      context.unlockedSkills
    );
    localAnswer.isOfflineResponse = true;

    return {
      message: localAnswer,
      useLocalEngine: true
    };
  }

  /**
   * Deterministic Sovereign Engine: Evaluates query with strict adherence to facts
   */
  private static evaluateLocalDeterministic(
    rawPrompt: string,
    selectedCity: CityPreset,
    cityIncidents: Incident[],
    activeAlerts: Alert[],
    generalRisk: GeneralRiskAnalysis,
    gps: PositionResult | undefined,
    history: CopilotMessage[],
    isOffline: boolean,
    unlockedSkills?: Record<string, boolean>
  ): CopilotMessage {
    const normalizeText = (str: string) => {
      return str
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .trim();
    };

    const prompt = normalizeText(rawPrompt);
    const timeStr = new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });

    // Track conversational context (previous message context)
    const lastUserMsg = [...history].reverse().find(m => m.sender === 'user')?.text || '';
    const combinedContext = normalizeText(`${lastUserMsg} ${rawPrompt}`);

    let text = '';
    let sourceType: CopilotSourceType = 'SYSTEM_ANALYSIS';
    let confidenceLevel: CopilotConfidenceLevel = 'MODERATE';
    let actions: CopilotAction[] = [];
    const relatedIncidentIds: string[] = [];

    const hasSkill = (id: string) => {
      // Les compétences de sécurité physique et de secours sont toujours débloquées pour tous les citoyens authentifiés
      const safetySkills = [
        'spatial_intelligence',
        'risk_anticipation',
        'predictive_rerouting',
        'sentinel_coordination',
        'armor_shield',
        'priority_broadcasting'
      ];
      if (safetySkills.includes(id)) {
        return true;
      }
      return unlockedSkills ? unlockedSkills[id] === true : true;
    };

    // --- CASE A: CRITICAL EMERGENCY / AGGRESSION / DIRECT THREAT ---
    // (ALWAYS ACCESSIBLE, NEVER GATED FOR CITIZEN SAFETY)
    // Using whole words/expressions and requiring context for ambiguous terms ('feu', 'accident', 'attaque')
    if (
      prompt.includes('agression') ||
      prompt.includes('agresse') ||
      prompt.includes('braquage') ||
      prompt.includes('braque') ||
      prompt.includes('on m attaque') ||
      prompt.includes('il m attaque') ||
      prompt.includes('suis en danger') ||
      prompt.includes('est en danger') ||
      prompt.includes('blesse') ||
      prompt.includes('secours') ||
      prompt.includes('urgence vitale') ||
      prompt.includes('au secours') ||
      prompt.includes('a l aide') ||
      prompt.includes('il y a le feu') ||
      prompt.includes('la maison brule') ||
      prompt.includes('j ai eu un accident') ||
      prompt.includes('victime d un accident') ||
      prompt.includes('on me suit') ||
      prompt.includes('on me poursuit') ||
      prompt.includes('inondation') ||
      prompt.includes('kidnapping') ||
      prompt.includes('enlever') ||
      prompt.includes('vol a main armee') ||
      prompt.includes('je saigne') ||
      prompt.includes('va mourir') ||
      prompt.includes('incendie')
    ) {
      sourceType = 'GENERAL_ADVICE';
      confidenceLevel = 'HIGH';
      text = `🚨 **CONSIGNES DE SÉCURITÉ IMMÉDIATE :**\n\n1. Mettez-vous immédiatement à l'abri dans un lieu fréquenté ou sécurisé.\n2. Ne tentez pas d'affronter une menace physique.\n3. **Déclenchez le bouton SOS** ci-dessous pour alerter vos proches et transmettre votre localisation.\n\n📞 **Numéros d'urgence officiels (Côte d'Ivoire) :**\n- **Police Secours :** 170 / 110\n- **Sapeurs-Pompiers (GSPM) :** 180\n- **SAMU :** 185`;
      actions = [
        { label: '🚨 Déclencher SOS d\'Urgence', actionType: 'TRIGGER_SOS' },
        { label: '📞 Appeler Police Secours (170)', actionType: 'CALL_EMERGENCY', payload: 'tel:170' }
      ];
      return {
        id: `copilot_${Date.now()}`,
        sender: 'copilot',
        text,
        timestamp: timeStr,
        sourceType,
        confidenceLevel,
        confidenceScore: generalRisk.score,
        actions,
        territorialContext: {
          city: selectedCity.name,
          riskScore: generalRisk.score,
          riskLabel: generalRisk.label,
          incidentCount: cityIncidents.length,
          activeAlertsCount: activeAlerts.length,
          gpsAccuracy: gps?.accuracy || null,
          isOffline,
          dataTimestamp: timeStr
        }
      };
    }

    // --- CASE B: SITUATION AROUND ME / GPS PROXIMITY / OÙ SUIS-JE ---
    else if (
      prompt.includes('autour de moi') ||
      prompt.includes('près de moi') ||
      prompt.includes('ma position') ||
      prompt.includes('autour') ||
      prompt.includes('où suis-je') ||
      prompt.includes('ou suis-je') ||
      prompt.includes('où suis je') ||
      prompt.includes('ou suis je')
    ) {
      if (gps && gps.locationAvailable) {
        // Calculate real distances
        const nearbyIncidents = cityIncidents.filter(inc => {
          const dist = calculateDistanceMeters(gps.lat, gps.lng, inc.location.lat, inc.location.lng);
          return dist <= 3500; // within 3.5 km
        });

        if (nearbyIncidents.length > 0) {
          sourceType = 'REAL_DATA';
          confidenceLevel = 'HIGH';

          const hasSpatial = hasSkill('spatial_intelligence');
          const hasRisk = hasSkill('risk_anticipation');

          text = `📍 **Situation autour de votre position actuelle (Rayon ~3.5 km) :**\n\nNous recensons **${nearbyIncidents.length} incident(s) vérifié(s)** à proximité :\n` +
            nearbyIncidents.map(i => {
              relatedIncidentIds.push(i.id);
              if (hasSpatial) {
                const dist = calculateDistanceMeters(gps.lat, gps.lng, i.location.lat, i.location.lng);
                const distKm = (dist / 1000).toFixed(1);
                return `• **${i.title}** à **${i.location.addressName}** (~${distKm} km) — Sévérité : *${i.severity.toUpperCase()}* (${i.confirmationsCount} confirmation(s))`;
              } else {
                return `• **${i.title}** à **${i.location.addressName}** — Sévérité : *${i.severity.toUpperCase()}* (${i.confirmationsCount} confirmation(s)) *(Débloquez 'Intelligence Spatiale' pour afficher les distances précises)*`;
              }
            }).join('\n') +
            (hasRisk
              ? `\n\n🛡️ **Indice de risque local :** ${generalRisk.label} (${generalRisk.score}/100).\n*Conseil :* ${generalRisk.advice}`
              : `\n\n💡 *Conseil :* Restez vigilant dans vos déplacements. *(Débloquez 'Anticipation des Menaces' pour afficher l'indice de risque chiffré)*`);

          actions = [{ label: '🗺️ Voir sur la carte', actionType: 'NAVIGATE_MAP' }];
        } else {
          sourceType = 'REAL_DATA';
          confidenceLevel = 'HIGH';
          text = `📍 **Situation autour de votre position actuelle (Rayon ~3.5 km) :**\n\nAucun incident actif n'est actuellement répertorié dans votre périmètre immédiat sur AfriSOS.\n\n🛡️ **Niveau de risque global à ${selectedCity.name} :** ${generalRisk.label} (${generalRisk.score}/100).\nRestez vigilant et signalez tout événement inhabituel.`;
          actions = [{ label: '🗺️ Explorer la carte', actionType: 'NAVIGATE_MAP' }];
        }
      } else {
        sourceType = 'SYSTEM_ANALYSIS';
        confidenceLevel = 'INSUFFICIENT_DATA';
        text = `📍 **Localisation GPS non disponible :**\nJe n'ai pas accès à vos coordonnées GPS exactes pour calculer les distances immédiates.\n\n📊 **Synthèse globale pour ${selectedCity.name} :**\n- ${cityIncidents.length} incident(s) actif(s) enregistré(s).\n- ${activeAlerts.length} alerte(s) officielle(s) en cours.\n- Indice de risque : **${generalRisk.label}** (${generalRisk.score}/100).\n\nActivez la géolocalisation pour une analysis au mètre près.`;
        actions = [{ label: '🗺️ Ouvrir la carte', actionType: 'NAVIGATE_MAP' }];
      }
    }

    // --- CASE B-bis: ACTIVE PROTECTED TRIP & CORRIDOR ANALYSIS ---
    else if (
      prompt.includes('mon trajet') ||
      prompt.includes('sur mon trajet') ||
      prompt.includes('analyse mon trajet') ||
      prompt.includes('état du trajet') ||
      prompt.includes('mon itinéraire')
    ) {
      const activeTrip = ProtectedTripRepository.getActiveTrip();
      if (activeTrip) {
        sourceType = 'REAL_DATA';
        confidenceLevel = 'HIGH';
        const tripPayload = {
          type: 'TRIP',
          destination: {
            name: activeTrip.destination.name,
            lat: activeTrip.destination.lat,
            lng: activeTrip.destination.lng
          },
          origin: {
            name: activeTrip.origin.name,
            lat: activeTrip.origin.lat,
            lng: activeTrip.origin.lng
          }
        };

        if (hasSkill('predictive_rerouting')) {
          const impacts = activeTrip.activeImpacts || [];
          if (impacts.length > 0) {
            text = `🚗 **État de votre trajet protégé :**\n\n- **Départ :** ${activeTrip.origin.name}\n- **Destination :** ${activeTrip.destination.name}\n- **Statut :** **${activeTrip.status}**\n\n🚨 **${impacts.length} perturbation(s) sur le tracé :**\n` +
              impacts.map(imp => `• [${imp.level.toUpperCase()}] **${imp.title}** (${imp.locationName}) à ~${imp.distanceKmToRoute}km (+${imp.estimatedDelayMinutes} min)`).join('\n') +
              `\n\n💡 **Recommandation :** Reroutage préventif conseillé.`;
            actions = [
              { label: '🗺️ Voir sur la carte', actionType: 'NAVIGATE_MAP', payload: tripPayload },
              { label: '🚨 Voir les alertes', actionType: 'NAVIGATE_ALERTS' }
            ];
          } else {
            text = `🚗 **État de votre trajet protégé :**\n\n- **Départ :** ${activeTrip.origin.name}\n- **Destination :** ${activeTrip.destination.name}\n- **Statut :** **${activeTrip.status}**\n\n🟢 **Corridor dégagé :** Aucun obstacle ni incident critique n'a été identifié sur votre axe de circulation.`;
            actions = [{ label: '🗺️ Voir le trajet sur la carte', actionType: 'NAVIGATE_MAP', payload: tripPayload }];
          }
        } else {
          text = `🚗 **Suivi de Trajet (${selectedCity.name}) :**\n\n- **Départ :** ${activeTrip.origin.name}\n- **Destination :** ${activeTrip.destination.name}\n\n💡 Débloquez la compétence **Recalcul Préventif** pour que l'IA calcule proactivement les retards et vous propose des déviations routières sécurisées de contournement en direct.`;
          actions = [{ label: '🗺️ Voir le trajet sur la carte', actionType: 'NAVIGATE_MAP', payload: tripPayload }];
        }
      } else {
        sourceType = 'SYSTEM_ANALYSIS';
        confidenceLevel = 'HIGH';
        text = `🚗 **Aucun trajet protégé actif en cours.**\n\nVous pouvez lancer la surveillance d'un itinéraire depuis le menu de protection de trajet pour que le Copilote surveille en temps réel les incidents sur votre axe.`;
        actions = [{ label: '🗺️ Explorer la carte', actionType: 'NAVIGATE_MAP' }];
      }
    }

    // --- CASE C: SPECIFIC DISTRICT / QUARTIER QUERY (Cocody, Yopougon, Plateau, Riviera, etc.) ---
    else if (
      this.containsDistrict(prompt, selectedCity) ||
      (this.isFollowUp(prompt) && this.containsDistrict(combinedContext, selectedCity))
    ) {
      const districtName = this.extractDistrict(prompt, selectedCity) || this.extractDistrict(combinedContext, selectedCity);
      
      if (districtName) {
        const districtIncidents = cityIncidents.filter(i => 
          (i.location.district && i.location.district.toLowerCase().includes(districtName.toLowerCase())) ||
          (i.location.addressName && i.location.addressName.toLowerCase().includes(districtName.toLowerCase())) ||
          (i.title && i.title.toLowerCase().includes(districtName.toLowerCase()))
        );

        const districtAlerts = activeAlerts.filter(a =>
          (a.location.district && a.location.district.toLowerCase().includes(districtName.toLowerCase())) ||
          (a.location.addressName && a.location.addressName.toLowerCase().includes(districtName.toLowerCase())) ||
          (a.title && a.title.toLowerCase().includes(districtName.toLowerCase()))
        );

        if (districtIncidents.length > 0 || districtAlerts.length > 0) {
          sourceType = 'REAL_DATA';
          confidenceLevel = 'HIGH';
          let detail = `🏘️ **Situation vérifiée pour le secteur ${districtName} :**\n\n`;

          if (districtAlerts.length > 0) {
            detail += `🚨 **${districtAlerts.length} Alerte(s) Officielle(s) :**\n` +
              districtAlerts.map(a => `• **${a.title}** (${a.location.addressName}) — Sévérité : *${a.severity.toUpperCase()}*`).join('\n') + '\n\n';
          }

          if (districtIncidents.length > 0) {
            detail += `📍 **${districtIncidents.length} Incident(s) signalés :**\n` +
              districtIncidents.map(i => {
                relatedIncidentIds.push(i.id);
                return `• **${i.title}** à ${i.location.addressName} [${i.confirmationsCount} confirmation(s)]`;
              }).join('\n');
          }

          text = detail;
          actions = [
            { label: `🗺️ Voir ${districtName} sur la carte`, actionType: 'NAVIGATE_MAP' },
            { label: '🚨 Voir les alertes', actionType: 'NAVIGATE_ALERTS' }
          ];
        } else {
          // STRICT RULE: Do not say "no danger", explain lack of reported incidents
          sourceType = 'REAL_DATA';
          confidenceLevel = 'HIGH';
          text = `ℹ️ **Secteur ${districtName} (${selectedCity.name}) :**\n\nJe n'ai pas de donnée vérifiable sur ce secteur actuellement.\n\n💡 **Conseils de prudence généraux :** Restez vigilant, observez votre environnement et privilégiez les axes bien éclairés.`;
          actions = [{ label: '🗺️ Vérifier sur la carte', actionType: 'NAVIGATE_MAP' }];
        }
      } else {
        sourceType = 'SYSTEM_ANALYSIS';
        confidenceLevel = 'UNVERIFIED';
        text = `Je n'ai pas pu identifier précisément le quartier demandé pour ${selectedCity.name}. Veuillez préciser le nom de la commune ou du repère (ex: *Cocody*, *Yopougon*, *Plateau*, *Marcory*).`;
      }
    }

    // --- CASE D: TRAFFIC / BLOCKED ROADS / ROUTE QUERY ---
    else if (
      prompt.includes('route') ||
      prompt.includes('bloqu') ||
      prompt.includes('trafic') ||
      prompt.includes('embouteillage') ||
      prompt.includes('circulation') ||
      prompt.includes('itinéraire') ||
      prompt.includes('passage')
    ) {
      const trafficIncidents = cityIncidents.filter(
        i => i.type === 'route_bloquee' || i.type === 'trafic' || i.type === 'accident'
      );

      if (trafficIncidents.length > 0) {
        sourceType = 'REAL_DATA';
        confidenceLevel = 'HIGH';
        text = `🚦 **Circulation & Axes perturbés à ${selectedCity.name} :**\n\nNous relevons **${trafficIncidents.length} perturbation(s) active(s)** sur le réseau routier :\n` +
          trafficIncidents.map(i => {
            relatedIncidentIds.push(i.id);
            return `• **${i.title}** à **${i.location.addressName}** — Statut : *${i.confidenceStatus}* (${i.confirmationsCount} confirmations)`;
          }).join('\n') +
          `\n\n💡 **Recommandation :** Évitez ces axes majeurs et privilégiez les déviations par les voies secondaires si disponibles.`;
        actions = [{ label: '🗺️ Voir les blocages sur la carte', actionType: 'NAVIGATE_MAP' }];
      } else {
        sourceType = 'REAL_DATA';
        confidenceLevel = 'MODERATE';
        text = `🟢 **Circulation générale à ${selectedCity.name} :**\nAucun blocage majeur ni accident bloquant n'est actuellement signalé sur les axes principaux répertoriés dans AfriSOS.\n\n*Rappel :* Les conditions de trafic peuvent évoluer rapidement aux heures de pointe.`;
        actions = [{ label: '🗺️ Consulter la carte', actionType: 'NAVIGATE_MAP' }];
      }
    }

    // --- CASE E: FLOODS / WEATHER / RAIN ---
    else if (
      prompt.includes('inondation') ||
      prompt.includes('pluie') ||
      prompt.includes('eau') ||
      prompt.includes('météo')
    ) {
      const floodIncidents = cityIncidents.filter(i => i.type === 'inondation');
      const floodAlerts = activeAlerts.filter(a => a.type === 'inondation');

      if (floodIncidents.length > 0 || floodAlerts.length > 0) {
        sourceType = 'REAL_DATA';
        confidenceLevel = 'HIGH';
        text = `🌧️ **Vigilance Inondations & Ruissellements (${selectedCity.name}) :**\n\n` +
          (floodAlerts.length > 0 ? `🚨 **Alertes officielles :**\n${floodAlerts.map(a => `• **${a.title}** (${a.location.addressName})`).join('\n')}\n\n` : '') +
          (floodIncidents.length > 0 ? `📍 **Signalements de voies inondées :**\n${floodIncidents.map(i => `• **${i.title}** (${i.location.addressName})`).join('\n')}\n\n` : '') +
          `⚠️ **Consignes de sécurité :** Ne tentez pas de franchir une voie immergée en véhicule léger ou à pied. L'eau en mouvement peut masquer des caniveaux à ciel ouvert.`;
        actions = [{ label: '🚨 Consulter les alertes météo', actionType: 'NAVIGATE_ALERTS' }];
      } else {
        sourceType = 'REAL_DATA';
        confidenceLevel = 'MODERATE';
        text = `🌤️ **Point Ruissellement & Inondation (${selectedCity.name}) :**\nAucune zone inondée n'est signalée sur le réseau urbain actuellement dans l'application AfriSOS.\n\n*Information générale :* En cas de forte averse tropicale, évitez les zones cuvettes et les carrefours à risque habituels.`;
      }
    }

    // --- CASE F: RISK & PRUDENCE / CAN I GO OUT? ---
    else if (
      prompt.includes('prudent') ||
      prompt.includes('sortir') ||
      prompt.includes('dangereux') ||
      prompt.includes('risque') ||
      prompt.includes('sécurité') ||
      prompt.includes('niveau de risque')
    ) {
      sourceType = 'SYSTEM_ANALYSIS';
      confidenceLevel = 'HIGH';

      if (hasSkill('risk_anticipation')) {
        text = `🛡️ **Évaluation Territoriale de Sécurité (${selectedCity.name}) :**\n\n- **Niveau de risque global :** **${generalRisk.label}** (Indice : ${generalRisk.score}/100)\n- **Incidents actifs dans la ville :** ${cityIncidents.length}\n- **Routes perturbées :** ${generalRisk.interruptedRoutes}\n- **Alertes officielles en cours :** ${activeAlerts.length}\n\n💡 **Analyse & Conseil :**\n${generalRisk.advice}\n\n*Facteurs pris en compte :* ${generalRisk.mainFactors.slice(0, 3).join(', ') || 'Corroboration des signalements Sentinelles'}.`;
      } else {
        text = `🛡️ **Situation Générale de Sécurité (${selectedCity.name}) :**\n\n- **Incidents actifs signalés :** ${cityIncidents.length}\n- **Alertes officielles en cours :** ${activeAlerts.length}\n\n💡 **Conseil général de prudence :** Restez attentif aux signalements en direct sur la carte et suivez les consignes de sécurité élémentaires. (Débloquez la compétence *Anticipation des Menaces* pour obtenir l'indice de risque précis calculé par l'algorithme d'AfriSOS).`;
      }

      actions = [
        { label: '📊 Détails Intelligence & Risques', actionType: 'NAVIGATE_INTELLIGENCE' },
        { label: '🗺️ Voir la carte en direct', actionType: 'NAVIGATE_MAP' }
      ];
    }

    // --- CASE G: TRUST SCORE / HOW DOES TRUST WORK ---
    else if (
      prompt.includes('score de confiance') ||
      prompt.includes('confiance') ||
      prompt.includes('sentinelle') ||
      prompt.includes('mon profil')
    ) {
      if ((prompt.includes('coordonner') || prompt.includes('rallier') || prompt.includes('activer') || prompt.includes('dispatch')) && !hasSkill('sentinel_coordination')) {
        sourceType = 'SYSTEM_ANALYSIS';
        confidenceLevel = 'UNVERIFIED';
        text = `🔒 **Compétence verrouillée : Coordination Citoyenne (sentinel_coordination)**\n\nLe ralliement tactique et la coordination de proximité du réseau de Sentinelles AfriSOS volontaires nécessitent la compétence **Coordination Citoyenne** (Niveau 4).`;
        actions = [{ label: '⚡ Débloquer la compétence', actionType: 'NAVIGATE_PROFILE' }];
        return {
          id: `copilot_${Date.now()}`,
          sender: 'copilot',
          text,
          timestamp: timeStr,
          sourceType,
          confidenceLevel,
          confidenceScore: generalRisk.score,
          actions,
          territorialContext: {
            city: selectedCity.name,
            riskScore: generalRisk.score,
            riskLabel: generalRisk.label,
            incidentCount: cityIncidents.length,
            activeAlertsCount: activeAlerts.length,
            gpsAccuracy: gps?.accuracy || null,
            isOffline,
            dataTimestamp: timeStr
          }
        };
      }

      sourceType = 'GENERAL_ADVICE';
      confidenceLevel = 'HIGH';
      text = `⭐ **Le Système de Confiance AfriSOS :**\n\nLe score de confiance (0 à 100) garantit l'intégrité des informations :\n\n1. **Signalements vérifiés :** Chaque confirmation par des témoins ou des Sentinelles augmente la fiabilité du signalement.\n2. **Réputation des membres :** Les utilisateurs réguliers gravissent les échelons (*Nouveau → Éclaireur → Sentinelle → Protecteur*).\n3. **Anti-Spam :** Les faux signalements répétés réduisent le poids des signalements de leur auteur.\n\nVous pouvez consulter et améliorer votre statut dans votre profil !`;
      actions = [{ label: '🛡️ Voir mon profil & Score', actionType: 'NAVIGATE_PROFILE' }];
    }

    // --- NEW CASE J: ADDITIONAL SOUVEREIGN GATES (ARMOR SHIELD, CITIZEN CORROBORATION, PRIORITY BROADCASTING) ---
    else if (prompt.includes('bouclier') || prompt.includes('escorte') || prompt.includes('corridor') || prompt.includes('suivi en direct')) {
      if (!hasSkill('armor_shield')) {
        sourceType = 'SYSTEM_ANALYSIS';
        confidenceLevel = 'UNVERIFIED';
        text = `🔒 **Compétence verrouillée : Bouclier Citoyen (armor_shield)**\n\nL'activation d'un corridor de déplacement hautement protégé sous escorte collaborative virtuelle et suivi géo-localisé continu nécessite la compétence **Bouclier Citoyen** (Niveau 10).`;
        actions = [{ label: '⚡ Débloquer la compétence', actionType: 'NAVIGATE_PROFILE' }];
        return {
          id: `copilot_${Date.now()}`,
          sender: 'copilot',
          text,
          timestamp: timeStr,
          sourceType,
          confidenceLevel,
          confidenceScore: generalRisk.score,
          actions,
          territorialContext: {
            city: selectedCity.name,
            riskScore: generalRisk.score,
            riskLabel: generalRisk.label,
            incidentCount: cityIncidents.length,
            activeAlertsCount: activeAlerts.length,
            gpsAccuracy: gps?.accuracy || null,
            isOffline,
            dataTimestamp: timeStr
          }
        };
      }
    }

    else if (prompt.includes('consens') || prompt.includes('voter') || prompt.includes('valider') || prompt.includes('corroborer') || prompt.includes('consensus')) {
      if (!hasSkill('citizen_corroboration')) {
        sourceType = 'SYSTEM_ANALYSIS';
        confidenceLevel = 'UNVERIFIED';
        text = `🔒 **Compétence verrouillée : Corroboration Décentralisée (citizen_corroboration)**\n\nL'accès au protocole de consensus décentralisé et de vote de corroboration d'incidents citoyens nécessite la compétence **Corroboration Décentralisée** (Niveau 7).`;
        actions = [{ label: '⚡ Débloquer la compétence', actionType: 'NAVIGATE_PROFILE' }];
        return {
          id: `copilot_${Date.now()}`,
          sender: 'copilot',
          text,
          timestamp: timeStr,
          sourceType,
          confidenceLevel,
          confidenceScore: generalRisk.score,
          actions,
          territorialContext: {
            city: selectedCity.name,
            riskScore: generalRisk.score,
            riskLabel: generalRisk.label,
            incidentCount: cityIncidents.length,
            activeAlertsCount: activeAlerts.length,
            gpsAccuracy: gps?.accuracy || null,
            isOffline,
            dataTimestamp: timeStr
          }
        };
      }
    }

    else if (prompt.includes('diffuser') || prompt.includes('prioritaire') || prompt.includes('diffusion d\'urgence')) {
      const skillsMod = ModuleRegistryRepository.getModuleFromCache('raphael_skills');
      const isSkillsActive = skillsMod && skillsMod.status === 'ACTIVE' && skillsMod.isCitizenVisible !== false;
      if (!isSkillsActive) {
        return {
          id: `copilot_${Date.now()}`,
          sender: 'copilot',
          text: `Cette fonctionnalité n'est pas disponible pour le moment.`,
          timestamp: timeStr,
          sourceType: 'SYSTEM_ANALYSIS',
          confidenceLevel: 'HIGH',
          confidenceScore: generalRisk.score,
          actions: [],
          territorialContext: {
            city: selectedCity.name,
            riskScore: generalRisk.score,
            riskLabel: generalRisk.label,
            incidentCount: cityIncidents.length,
            activeAlertsCount: activeAlerts.length,
            gpsAccuracy: gps?.accuracy || null,
            isOffline,
            dataTimestamp: timeStr
          }
        };
      }
      if (!hasSkill('priority_broadcasting')) {
        sourceType = 'SYSTEM_ANALYSIS';
        confidenceLevel = 'UNVERIFIED';
        text = `🔒 **Compétence verrouillée : Diffusion d'Urgence (priority_broadcasting)**\n\nLe pouvoir de diffusion d'alertes géolocalisées ultra-prioritaires sur le réseau d'AfriSOS nécessite la compétence **Diffusion d'Urgence** (Niveau 5).`;
        actions = [{ label: '⚡ Débloquer la compétence', actionType: 'NAVIGATE_PROFILE' }];
        return {
          id: `copilot_${Date.now()}`,
          sender: 'copilot',
          text,
          timestamp: timeStr,
          sourceType,
          confidenceLevel,
          confidenceScore: generalRisk.score,
          actions,
          territorialContext: {
            city: selectedCity.name,
            riskScore: generalRisk.score,
            riskLabel: generalRisk.label,
            incidentCount: cityIncidents.length,
            activeAlertsCount: activeAlerts.length,
            gpsAccuracy: gps?.accuracy || null,
            isOffline,
            dataTimestamp: timeStr
          }
        };
      }
    }

    // --- CASE DOWNLOAD / INSTALL / PLAY STORE / APP STORE ---
    else if (
      prompt.includes('play store') ||
      prompt.includes('playstore') ||
      prompt.includes('app store') ||
      prompt.includes('appstore') ||
      prompt.includes('telecharger l\'app') ||
      prompt.includes('telecharger l app') ||
      prompt.includes('telecharger l\'application') ||
      prompt.includes('telecharger l application') ||
      prompt.includes('installer l\'app') ||
      prompt.includes('installer l app') ||
      prompt.includes('installer l\'application') ||
      prompt.includes('installer l application') ||
      prompt.includes('telecharger') ||
      prompt.includes('installer') ||
      prompt.includes('telechargement')
    ) {
      sourceType = 'GENERAL_ADVICE';
      confidenceLevel = 'HIGH';
      text = `Notre application AfriSOS est une **PWA (Progressive Web App)** souveraine ! Elle n'est pas encore disponible sur le Google Play Store ni sur l'Apple App Store.\n\nTu peux l'installer très facilement directement sur ton smartphone (depuis Chrome sur Android, ou Safari sur iPhone) ou sur ton ordinateur depuis ton navigateur web actuel en l'ajoutant à ton écran d'accueil. Les versions sur les stores officiels viendront dans de futures mises à jour !`;
      actions = [];
      return {
        id: `copilot_${Date.now()}`,
        sender: 'copilot',
        text,
        timestamp: timeStr,
        sourceType,
        confidenceLevel,
        confidenceScore: generalRisk.score,
        actions,
        territorialContext: {
          city: selectedCity.name,
          riskScore: generalRisk.score,
          riskLabel: generalRisk.label,
          incidentCount: cityIncidents.length,
          activeAlertsCount: activeAlerts.length,
          gpsAccuracy: gps?.accuracy || null,
          isOffline,
          dataTimestamp: timeStr
        }
      };
    }

    // --- CASE G-TER: CHECK FOR LOCKED, INACTIVE, HIDDEN OR COMING-SOON MODULES ---
    else if (
      (() => {
        const allModulesMap = ModuleRegistryRepository.getModulesFromCache().modules;
        const isModAvailable = (mod: any): boolean => {
          if (!mod) return false;
          if (mod.status !== 'ACTIVE' || mod.isCitizenVisible === false) return false;
          if (mod.parentId && allModulesMap[mod.parentId]) {
            const parent = allModulesMap[mod.parentId];
            if (parent.status !== 'ACTIVE' || parent.isCitizenVisible === false) return false;
          }
          return true;
        };

        const disabledModulesList = Object.values(allModulesMap).filter(m => !isModAvailable(m));

        for (const mod of disabledModulesList) {
          const modNameNorm = normalizeText(mod.name);
          const keywords = [modNameNorm];
          if (mod.id === 'family_cercle' || mod.id === 'cercle_familial') {
            keywords.push('cercle familial', 'famille', 'cercle');
          }
          if (mod.id === 'wallet' || mod.id === 'wallet_recharge' || mod.id === 'cosmetic_token_satchel') {
            keywords.push('wallet', 'solde', 'portefeuille', 'jeton', 'jetons', 'token', 'tokens', 'recharger', 'satchel');
          }
          if (mod.id === 'services' || mod.id === 'services_pro' || mod.id === 'espace_pro' || mod.id === 'pro_verification') {
            keywords.push('services', 'espace pro', 'services pro', 'depannage', 'professionnel');
          }
          if (mod.id === 'sentinel' || mod.id === 'become_sentinel') {
            keywords.push('sentinelle', 'sentinelles', 'devenir sentinelle');
          }
          if (mod.id === 'avatar_3d' || mod.id === 'avatar_shop') {
            keywords.push('avatar 3d', 'avatars 3d', 'boutique d avatar', 'boutique avatar');
          }
          if (mod.id === 'raphael_skills') {
            keywords.push('competence', 'competences', 'arbre de competences');
          }
          if (mod.id === 'explore') {
            keywords.push('explorer', 'metropole', 'visite');
          }

          if (keywords.some(kw => kw.length > 2 && prompt.includes(kw))) {
            text = `Cette fonctionnalité n'est pas disponible pour le moment.`;
            return true;
          }
        }
        return false;
      })()
    ) {
      sourceType = 'SYSTEM_ANALYSIS';
      confidenceLevel = 'HIGH';
      return {
        id: `copilot_${Date.now()}`,
        sender: 'copilot',
        text,
        timestamp: timeStr,
        sourceType,
        confidenceLevel,
        confidenceScore: generalRisk.score,
        actions: [],
        territorialContext: {
          city: selectedCity.name,
          riskScore: generalRisk.score,
          riskLabel: generalRisk.label,
          incidentCount: cityIncidents.length,
          activeAlertsCount: activeAlerts.length,
          gpsAccuracy: gps?.accuracy || null,
          isOffline,
          dataTimestamp: timeStr
        }
      };
    }

    // --- CASE H: HOW TO REPORT AN INCIDENT ---
    else if (
      prompt.includes('comment signaler') ||
      prompt.includes('faire un signalement') ||
      prompt.includes('signaler un incident') ||
      prompt.includes('poster une alerte')
    ) {
      sourceType = 'GENERAL_ADVICE';
      confidenceLevel = 'HIGH';
      text = `📢 **Comment signaler un incident sur AfriSOS :**\n\n1. Cliquez sur le bouton central **« Signaler »** dans la barre de navigation principale en bas.\n2. Choisissez la catégorie (*Accident, Inondation, Incendie, Route bloquée, etc.*).\n3. Confirmez la localisation GPS automatique ou ajustez le repère.\n4. Ajoutez une description concise et une photo si vous êtes en sécurité.\n\n*Règle d'or :* Ne vous mettez jamais en danger pour effectuer un signalement.`;
      actions = [{ label: '➕ Ouvrir la page de Signalement', actionType: 'NAVIGATE_REPORT' }];
    }

    // --- CASE I: WHAT DOES AN ALERT MEAN? ---
    else if (
      prompt.includes('que signifie') ||
      prompt.includes('comprendre') ||
      prompt.includes('alerte')
    ) {
      sourceType = 'GENERAL_ADVICE';
      confidenceLevel = 'HIGH';
      text = `🚨 **Comprendre les Alertes Officielles AfriSOS :**\n\n- **Critique (Rouge) :** Danger vital immédiat (inondation massive, violent incendie, incident de sécurité grave).\n- **Élevé (Orange) :** Perturbation sévère nécessitant un contournement ou une vigilance accrue.\n- **Modéré (Jaune) :** Ralentissement ou obstacle temporaire.\n- **Info (Bleu) :** Information préventive ou travaux de voirie.\n\nToutes les alertes officielles sont validées par l'Intelligence Engine et le centre de gouvernance.`;
      actions = [{ label: '🚨 Consulter les alertes actives', actionType: 'NAVIGATE_ALERTS' }];
    }

    // --- CASE J: SALUTATIONS COURTES DE SECOURS HORS-LIGNE ---
    else if (
      this.isSimpleGreeting(rawPrompt)
    ) {
      sourceType = undefined as any;
      confidenceLevel = undefined as any;
      text = `Salut ! La forme ? Qu'est-ce qui t'amène de beau aujourd'hui ?`;
      actions = [];
    }

    // --- CASE L: REPLI HONNÊTE SI LE MODÈLE EST INDISPONIBLE OU LENT ---
    else {
      sourceType = undefined as any;
      confidenceLevel = undefined as any;
      const strictlyOffline = isOffline && typeof navigator !== 'undefined' && !navigator.onLine;
      if (strictlyOffline && hasSkill('sovereign_autonomy')) {
        // Autonomie Souveraine : sans réseau, Raphaël reste utile avec les données déjà en mémoire dans l'appareil
        text = `🛰️ **Autonomie Souveraine (sans réseau)**\n\nJe ne peux pas réfléchir en détail sans connexion, mais voici l'essentiel pour **${selectedCity.name}** :\n\n- Niveau de vigilance (dernières données reçues) : **${generalRisk.label}**\n- Incidents connus en mémoire : **${cityIncidents.length}**\n- Urgences : **Police 110 • Pompiers 180 • SAMU 185**\n\nEn cas de danger, appelle directement ces numéros. Dès que le réseau revient, je pourrai répondre en entier.`;
        sourceType = 'SYSTEM_ANALYSIS';
        confidenceLevel = 'MODERATE';
      } else {
        text = `Je n'ai pas pu répondre, réessaie dans un instant.`;
      }
      actions = [];
    }

    // Add offline disclaimer ONLY if strictly offline (navigator.onLine === false)
    if (isOffline && typeof navigator !== 'undefined' && !navigator.onLine) {
      text = `⚠️ *Mode Hors-Ligne : Les données en direct ne peuvent pas être synchronisées. L'analyse ci-dessous est basée sur le cache local.* \n\n` + text;
    }

    return {
      id: `copilot_${Date.now()}`,
      sender: 'copilot',
      text,
      timestamp: timeStr,
      sourceType,
      confidenceLevel,
      confidenceScore: generalRisk.score,
      relatedIncidentIds: relatedIncidentIds.length > 0 ? relatedIncidentIds : undefined,
      suggestions: this.generateSuggestions(prompt, selectedCity, cityIncidents, activeAlerts),
      actions,
      territorialContext: {
        city: selectedCity.name,
        riskScore: generalRisk.score,
        riskLabel: generalRisk.label,
        incidentCount: cityIncidents.length,
        activeAlertsCount: activeAlerts.length,
        gpsAccuracy: gps?.accuracy || null,
        isOffline,
        dataTimestamp: timeStr
      }
    };
  }

  /**
   * Generates smart context-relevant suggestions without duplicates
   */
  private static generateSuggestions(
    prompt: string,
    city: CityPreset,
    incidents: Incident[],
    alerts: Alert[]
  ): string[] {
    const p = prompt.toLowerCase();
    
    // Only offer territorial suggestions if query is about safety, districts, routes, or navigation
    const isTerritorialQuery = 
      p.includes('sécurité') || 
      p.includes('incident') || 
      p.includes('route') || 
      p.includes('quartier') || 
      p.includes('alerte') || 
      p.includes('cocody') || 
      p.includes('yopougon') || 
      p.includes('plateau') || 
      p.includes('risque') || 
      p.includes('sortir') || 
      p.includes('danger');

    if (!isTerritorialQuery) {
      return [];
    }

    const suggestions: string[] = [];
    const firstDistrict = city.districts[0] || 'Cocody';
    const secondDistrict = city.districts[1] || 'Plateau';

    if (!p.includes('autour')) {
      suggestions.push('Que se passe-t-il autour de moi ?');
    }
    if (!p.includes('route') && !p.includes('circulation')) {
      suggestions.push('Quelles sont les routes bloquées ?');
    }
    if (!p.includes(firstDistrict.toLowerCase())) {
      suggestions.push(`Y a-t-il des incidents à ${firstDistrict} ?`);
    } else if (!p.includes(secondDistrict.toLowerCase())) {
      suggestions.push(`Quelle est la situation à ${secondDistrict} ?`);
    }

    return suggestions.slice(0, 2);
  }

  /**
   * Derives smart UI action links based on query
   */
  private static deriveSmartActions(
    prompt: string,
    incidents: Incident[],
    alerts: Alert[]
  ): CopilotAction[] {
    const p = prompt.toLowerCase();
    const actions: CopilotAction[] = [];

    if (p.includes('carte') || p.includes('autour') || p.includes('route') || p.includes('où')) {
      actions.push({ label: '🗺️ Afficher la Carte', actionType: 'NAVIGATE_MAP' });
    }
    if (p.includes('alerte') || alerts.length > 0) {
      actions.push({ label: '🚨 Voir les Alertes', actionType: 'NAVIGATE_ALERTS' });
    }
    if (p.includes('profil') || p.includes('confiance')) {
      actions.push({ label: '🛡️ Mon Score de Confiance', actionType: 'NAVIGATE_PROFILE' });
    }

    return actions;
  }

  private static containsDistrict(text: string, city: CityPreset): boolean {
    const lower = text.toLowerCase();
    return city.districts.some(d => lower.includes(d.toLowerCase()));
  }

  private static extractDistrict(text: string, city: CityPreset): string | null {
    const lower = text.toLowerCase();
    for (const d of city.districts) {
      if (lower.includes(d.toLowerCase())) {
        return d;
      }
    }
    return null;
  }

  private static isFollowUp(text: string): boolean {
    const lower = text.toLowerCase();
    return (
      lower.startsWith('et ') ||
      lower.includes('maintenant') ||
      lower.includes('aussi') ||
      lower.includes('et pour') ||
      lower.length < 25
    );
  }

  /**
   * Generates a deterministic daily summary for the home screen (Local Engine)
   */
  static getDailySummaryLocal(selectedCity: CityPreset, cityIncidents: Incident[], activeAlerts: Alert[]): string {
    const generalRisk = calculateGeneralRisk(cityIncidents);
    const criticalIncs = cityIncidents.filter(i => i.severity === 'critique');
    const cityName = selectedCity.name;

    let summary = `Bonjour ! Voici ton point de situation pour **${cityName}**. `;

    if (cityIncidents.length === 0 && activeAlerts.length === 0) {
      summary += "La zone est actuellement calme et aucun incident majeur n'est signalé. Profites-en bien !";
    } else {
      const parts: string[] = [];
      if (activeAlerts.length > 0) {
        parts.push(`Il y a **${activeAlerts.length} alerte(s) officielle(s)** en cours.`);
      }
      if (criticalIncs.length > 0) {
        parts.push(`**${criticalIncs.length} incident(s) critique(s)** demandent une attention particulière.`);
      } else if (cityIncidents.length > 0) {
        parts.push(`**${cityIncidents.length} signalement(s)** communautaire(s) sont actifs.`);
      }
      
      summary += parts.join(' ') + ` Le niveau de risque est jugé **${generalRisk.label.toLowerCase()}**.`;
    }

    summary += `\n\n🛡️ **Conseil :** ${generalRisk.advice}`;
    
    return summary;
  }

  /**
   * Generates a more detailed AI summary via Gemini
   */
  static async getDailySummaryAI(context: CopilotQueryContext, cityIncidents: Incident[], activeAlerts: Alert[]): Promise<string> {
    const { selectedCity } = context;
    const generalRisk = calculateGeneralRisk(cityIncidents);
    
    const prompt = `Génère un sommaire quotidien proactif de 3 phrases maximum pour la ville de ${selectedCity.name}. 
    Utilise les données suivantes : ${cityIncidents.length} incidents actifs, ${activeAlerts.length} alertes. 
    Indice de risque : ${generalRisk.score}/100 (${generalRisk.label}). 
    Conseil actuel : ${generalRisk.advice}. 
    Sois rassurant mais vigilant, utilise le tutoiement.`;

    try {
      const result = await this.query({
        ...context,
        prompt
      });
      return result.message.text;
    } catch (err) {
      console.warn('[CopilotService] AI Summary failed, using local version:', err);
      return this.getDailySummaryLocal(selectedCity, cityIncidents, activeAlerts);
    }
  }
}
