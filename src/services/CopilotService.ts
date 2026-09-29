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
import { calculateGeneralRisk, GeneralRiskAnalysis, calculateDistanceMeters } from './IntelligenceService';
import { LocationService, PositionResult } from './LocationService';

export interface CopilotQueryContext {
  prompt: string;
  selectedCity: CityPreset;
  conversationHistory: CopilotMessage[];
  currentGps?: PositionResult;
  userTrustScore?: number;
  userRole?: string;
  unlockedSkills?: Record<string, boolean>;
}

export interface CopilotResponseResult {
  message: CopilotMessage;
  useLocalEngine: boolean;
}

export class CopilotService {
  /**
   * Main query handler: Attempts server-side AI with grounding,
   * falls back seamlessly to the deterministic local intelligence engine.
   */
  static async query(context: CopilotQueryContext): Promise<CopilotResponseResult> {
    const { prompt, selectedCity, conversationHistory } = context;
    const isOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;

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
        const res = await fetch('/api/copilot/query', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            prompt,
            conversationHistory: conversationHistory.slice(-6), // last 6 turns for context
            territorialContext,
            userLocation: context.currentGps?.locationAvailable ? {
              lat: context.currentGps.lat,
              lng: context.currentGps.lng,
              accuracy: context.currentGps.accuracy,
              address: context.currentGps.addressName
            } : null,
            selectedCity,
            unlockedSkills: context.unlockedSkills
          })
        });

        if (res.ok) {
          const data = await res.json();
          if (data.success && data.text) {
            const aiMessage: CopilotMessage = {
              id: `copilot_${Date.now()}`,
              sender: 'copilot',
              text: data.text,
              timestamp: new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }),
              sourceType: data.sourceType || 'SYSTEM_ANALYSIS',
              confidenceLevel: data.confidenceLevel || 'HIGH',
              confidenceScore: generalRisk.score,
              suggestions: this.generateSuggestions(prompt, selectedCity, cityIncidents, activeAlerts),
              actions: this.deriveSmartActions(prompt, cityIncidents, activeAlerts),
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

            return { message: aiMessage, useLocalEngine: false };
          }
        }
      } catch (err) {
        console.warn('[CopilotService] Backend call failed, using deterministic sovereign engine:', err);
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
    const prompt = rawPrompt.toLowerCase().trim();
    const timeStr = new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });

    // Track conversational context (previous message context)
    const lastUserMsg = [...history].reverse().find(m => m.sender === 'user')?.text.toLowerCase() || '';
    const combinedContext = `${lastUserMsg} ${prompt}`;

    let text = '';
    let sourceType: CopilotSourceType = 'SYSTEM_ANALYSIS';
    let confidenceLevel: CopilotConfidenceLevel = 'MODERATE';
    let actions: CopilotAction[] = [];
    const relatedIncidentIds: string[] = [];

    const hasSkill = (id: string) => unlockedSkills ? unlockedSkills[id] === true : true;

    // --- CASE A: CRITICAL EMERGENCY / AGGRESSION / DIRECT THREAT ---
    // (ALWAYS ACCESSIBLE, NEVER GATED FOR CITIZEN SAFETY)
    if (
      prompt.includes('agression') ||
      prompt.includes('braquage') ||
      prompt.includes('attaque') ||
      prompt.includes('suis en danger') ||
      prompt.includes('blessé') ||
      prompt.includes('secours') ||
      prompt.includes('urgence vitale')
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
      if (!hasSkill('spatial_intelligence')) {
        sourceType = 'SYSTEM_ANALYSIS';
        confidenceLevel = 'UNVERIFIED';
        text = `🔒 **Compétence verrouillée : Intelligence Spatiale (spatial_intelligence)**\n\nPour que je puisse analyser l'état de votre terrain et cartographier les incidents autour de vous, vous devez débloquer la compétence **Intelligence Spatiale** dans votre arbre d'Évolution d'IA.`;
        actions = [{ label: '⚡ Voir mon Évolution', actionType: 'NAVIGATE_PROFILE' }];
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

      if (gps && gps.locationAvailable) {
        // Calculate real distances
        const nearbyIncidents = cityIncidents.filter(inc => {
          const dist = calculateDistanceMeters(gps.lat, gps.lng, inc.location.lat, inc.location.lng);
          return dist <= 3500; // within 3.5 km
        });

        if (nearbyIncidents.length > 0) {
          sourceType = 'REAL_DATA';
          confidenceLevel = 'HIGH';
          text = `📍 **Situation autour de votre position actuelle (Rayon ~3.5 km) :**\n\nNous recensons **${nearbyIncidents.length} incident(s) vérifié(s)** à proximité :\n` +
            nearbyIncidents.map(i => {
              const dist = calculateDistanceMeters(gps.lat, gps.lng, i.location.lat, i.location.lng);
              const distKm = (dist / 1000).toFixed(1);
              relatedIncidentIds.push(i.id);
              return `• **${i.title}** à **${i.location.addressName}** (~${distKm} km) — Sévérité : *${i.severity.toUpperCase()}* (${i.confirmationsCount} confirmation(s))`;
            }).join('\n') +
            `\n\n🛡️ **Indice de risque local :** ${generalRisk.label} (${generalRisk.score}/100).\n*Conseil :* ${generalRisk.advice}`;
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
      if (!hasSkill('predictive_rerouting')) {
        sourceType = 'SYSTEM_ANALYSIS';
        confidenceLevel = 'UNVERIFIED';
        text = `🔒 **Compétence verrouillée : Recalcul Préventif (predictive_rerouting)**\n\nL'analyse proactive des perturbations sur votre tracé et le calcul d'itinéraires alternatifs ultra-sécurisés de contournement nécessitent la compétence **Recalcul Préventif** (Niveau 5).`;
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

      const activeTrip = ProtectedTripRepository.getActiveTrip();
      if (activeTrip) {
        sourceType = 'REAL_DATA';
        confidenceLevel = 'HIGH';
        const impacts = activeTrip.activeImpacts || [];
        if (impacts.length > 0) {
          text = `🚗 **État de votre trajet protégé :**\n\n- **Départ :** ${activeTrip.origin.name}\n- **Destination :** ${activeTrip.destination.name}\n- **Statut :** **${activeTrip.status}**\n\n🚨 **${impacts.length} perturbation(s) sur le tracé :**\n` +
            impacts.map(imp => `• [${imp.level.toUpperCase()}] **${imp.title}** (${imp.locationName}) à ~${imp.distanceKmToRoute}km (+${imp.estimatedDelayMinutes} min)`).join('\n') +
            `\n\n💡 **Recommandation :** Reroutage préventif conseillé.`;
          actions = [
            { label: '🗺️ Voir sur la carte', actionType: 'NAVIGATE_MAP' },
            { label: '🚨 Voir les alertes', actionType: 'NAVIGATE_ALERTS' }
          ];
        } else {
          text = `🚗 **État de votre trajet protégé :**\n\n- **Départ :** ${activeTrip.origin.name}\n- **Destination :** ${activeTrip.destination.name}\n- **Statut :** **${activeTrip.status}**\n\n🟢 **Corridor dégagé :** Aucun obstacle ni incident critique n'a été identifié sur votre axe de circulation.`;
          actions = [{ label: '🗺️ Voir le trajet sur la carte', actionType: 'NAVIGATE_MAP' }];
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
          text = `ℹ️ **Secteur ${districtName} (${selectedCity.name}) :**\n\nJe ne dispose d'aucun signalement actif ni alerte officielle répertoriée dans le secteur **${districtName}** dans la base de données AfriSOS actuellement.\n\n💡 *Note de sécurité :* Cela signifie qu'aucun événement n'a été remonté par les Sentinelles ou la communauté pour ce quartier récemment. Restez vigilant lors de vos déplacements.`;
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
      if (!hasSkill('risk_anticipation')) {
        sourceType = 'SYSTEM_ANALYSIS';
        confidenceLevel = 'UNVERIFIED';
        text = `🔒 **Compétence verrouillée : Anticipation des Menaces (risk_anticipation)**\n\nL'évaluation de l'indice de risque territorial et les conseils d'orientation sécuritaire nécessitent de débloquer la compétence **Anticipation des Menaces** (Niveau 3).`;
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

      sourceType = 'SYSTEM_ANALYSIS';
      confidenceLevel = 'HIGH';
      text = `🛡️ **Évaluation Territoriale de Sécurité (${selectedCity.name}) :**\n\n- **Niveau de risque global :** **${generalRisk.label}** (Indice : ${generalRisk.score}/100)\n- **Incidents actifs dans la ville :** ${cityIncidents.length}\n- **Routes perturbées :** ${generalRisk.interruptedRoutes}\n- **Alertes officielles en cours :** ${activeAlerts.length}\n\n💡 **Analyse & Conseil :**\n${generalRisk.advice}\n\n*Facteurs pris en compte :* ${generalRisk.mainFactors.slice(0, 3).join(', ') || 'Corroboration des signalements Sentinelles'}.`;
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

    // --- CASE J: CHITCHAT / GREETINGS / WHO ARE YOU ---
    else if (
      prompt === 'bonjour' ||
      prompt === 'bonsoir' ||
      prompt === 'salut' ||
      prompt === 'coucou' ||
      prompt === 'hello' ||
      prompt.startsWith('bonjour ') ||
      prompt.startsWith('bonsoir ') ||
      prompt.startsWith('salut ') ||
      prompt.includes('comment vas-tu') ||
      prompt.includes('comment tu vas') ||
      prompt.includes('ça va') ||
      prompt.includes('ca va') ||
      prompt.includes('qui es-tu') ||
      prompt.includes('qui est tu') ||
      prompt.includes('t\'es qui') ||
      prompt.includes('présente-toi') ||
      prompt.includes('merci')
    ) {
      sourceType = 'GENERAL_ADVICE';
      confidenceLevel = 'HIGH';
      if (prompt.includes('merci')) {
        text = `Je vous en prie ! C'est un réel plaisir de vous assister. N'hésitez pas si vous avez la moindre question sur la sécurité ou vos déplacements à **${selectedCity.name}**. Prenez bien soin de vous !`;
      } else if (prompt.includes('qui es-tu') || prompt.includes('qui est tu') || prompt.includes('t\'es qui') || prompt.includes('présente-toi')) {
        text = `Je suis **Raphaël**, l'Assistant Souverain d'Intelligence Territoriale et de Sécurité Citoyenne d'Afri SOS.\n\nJe suis conçu pour vous protéger, analyser les risques sur vos itinéraires, centraliser les alertes en temps réel et coordonner la solidarité entre citoyens à **${selectedCity.name}** et à travers le continent. Comment puis-je vous être utile aujourd'hui ?`;
      } else {
        text = `Bonjour ! Je vais très bien, merci de demander. Je suis toujours ravi d'échanger avec vous et de veiller sur votre sécurité à **${selectedCity.name}**.\n\nQue puis-je faire pour vous aujourd'hui ? Vous pouvez me demander l'état des routes, la météo, la situation dans un quartier ou me poser toute autre question !`;
      }
      actions = [
        { label: '🗺️ Explorer la carte', actionType: 'NAVIGATE_MAP' },
        { label: '🚨 Voir les alertes', actionType: 'NAVIGATE_ALERTS' }
      ];
    }

    // --- CASE K: GENERAL CITY SUMMARY (DEFAULT) ---
    else {
      sourceType = cityIncidents.length > 0 ? 'REAL_DATA' : 'SYSTEM_ANALYSIS';
      confidenceLevel = 'MODERATE';
      text = `🤖 **Synthèse Territoriale AfriSOS — ${selectedCity.name} :**\n\n- **Incidents actifs enregistrés :** ${cityIncidents.length}\n- **Niveau de risque estimé :** **${generalRisk.label}** (${generalRisk.score}/100)\n- **Alertes officielles :** ${activeAlerts.length} en cours\n- **Axes perturbés :** ${generalRisk.interruptedRoutes}\n\n${generalRisk.advice}\n\n*Vous pouvez me poser une question précise sur un quartier (ex: Cocody, Yopougon, Plateau), sur les routes bloquées, ou sur les consignes de sécurité.*`;
      actions = [
        { label: '🗺️ Explorer la carte', actionType: 'NAVIGATE_MAP' },
        { label: '🚨 Voir les alertes', actionType: 'NAVIGATE_ALERTS' }
      ];
    }

    // Add offline disclaimer if offline
    if (isOffline) {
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
    if (!p.includes('prudent') && !p.includes('sortir')) {
      suggestions.push('Est-ce prudent de sortir maintenant ?');
    }

    return suggestions.slice(0, 3);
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
}
