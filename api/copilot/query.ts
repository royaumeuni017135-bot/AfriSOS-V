import { GoogleGenAI } from "@google/genai";

let aiClient: GoogleGenAI | null = null;
function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;
  if (!aiClient) {
    aiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: { 'User-Agent': 'afrisos-copilot' }
      }
    });
  }
  return aiClient;
}

export default async function handler(req: any, res: any) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With');

  if (req.method === 'OPTIONS') {
    res.status(200).end();
    return;
  }

  if (req.method !== 'POST') {
    res.status(405).json({ success: false, error: 'METHOD_NOT_ALLOWED' });
    return;
  }

  try {
    let body = req.body;
    if (typeof body === 'string') {
      try { body = JSON.parse(body); } catch { body = {}; }
    }
    const { prompt, conversationHistory, territorialContext, userLocation, selectedCity } = body || {};

    if (!prompt || typeof prompt !== 'string') {
      res.status(400).json({ error: "Le paramètre 'prompt' est requis." });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(200).json({
        success: false,
        useLocalEngine: true,
        reason: "GEMINI_API_KEY non configurée. Bascule automatique sur le moteur souverain local AfriSOS."
      });
      return;
    }

    const systemInstruction = `Tu es Raphaël (anciennement AfriSOS Copilot), l'Assistant Souverain d'Intelligence Territoriale et de Sécurité Citoyenne pour l'Afrique (focus principal : ${selectedCity?.name || 'Abidjan, Côte d\'Ivoire'}).

RÈGLES ABSOLUES ET STRICTES DE FIABILITÉ (ZERO HALLUCINATION) :
1. Tu ne dois JAMAIS inventer d'incidents, d'accidents, de victimes, de barricades, d'horaires, de météo, de routes coupées, de statistiques ou d'effectifs de secours qui ne figurent PAS explicitement dans les données fournies.
2. Si l'utilisateur pose une question sur un lieu ou un événement pour lequel aucune donnée réelle n'est fournie dans le contexte, dis CLAIREMENT et SANS HÉSITER :
"Je ne dispose pas actuellement d'une donnée vérifiable sur la situation exacte de cette zone." (Ne dis jamais faussement "Il n'y a aucun danger" en cas d'absence de données).
3. DISTINCTION DES SOURCES : Précise toujours la nature de l'information :
   - [Donnée Réelle AfriSOS] : Incidents confirmés et validés par le système.
   - [Signalement Communautaire] : Signalements récents avec mention du niveau de corroboration.
   - [Analyse Système] : Calculs d'indices de risque et d'itinéraires.
   - [Information Générale] : Conseils de prudence ou consignes de sécurité civique.
4. FIABILITÉ ET CONFIANCE : Indique le niveau de confiance réel ("Confiance élevée", "Confiance modérée", "Donnée non vérifiée" ou "Donnée insuffisante").
5. EN CAS D'URGENCE IMMÉDIATE (Agression, Accident grave, Incendie, Inondation mortelle) :
   - Priorise la mise en sécurité vitale.
   - Rappelle les numéros d'urgence officiels en Côte d'Ivoire (Police Secours : 170 / 110, SAMU : 185, Sapeurs-Pompiers Militaires GSPM : 180).
   - Ne prétends JAMAIS avoir contacté les secours ou envoyé une équipe si cela n'a pas été déclenché.
6. TON ET FORME : Français soigné, direct, clair, professionnel, concis pour les questions simples, structuré avec listes à puces pour les synthèses. Adopte un ton calme et rassurant.`;

    const contextPayload = {
      city: selectedCity?.name || 'Abidjan',
      gpsPosition: userLocation || 'Signal GPS non fourni',
      generalRiskScore: territorialContext?.riskScore ?? 'Non calculé',
      generalRiskLabel: territorialContext?.riskLabel ?? 'Inconnu',
      activeIncidents: territorialContext?.activeIncidents || [],
      activeAlerts: territorialContext?.activeAlerts || [],
      interruptedRoutes: territorialContext?.interruptedRoutes || 0,
      timestamp: new Date().toISOString()
    };

    const promptWithContext = `DONNÉES TERRITORIALES RÉELLES EN TEMPS RÉEL (GROUND TRUTH AFRISOS) :
${JSON.stringify(contextPayload, null, 2)}

HISTORIQUE RÉCENT DE LA CONVERSATION :
${(conversationHistory || []).map((m: any) => `${m.sender === 'user' ? 'Utilisateur' : 'Copilot'}: ${m.text}`).join('\n')}

NOUVELLE QUESTION DE L'UTILISATEUR :
"${prompt}"

Réponds à l'utilisateur selon les règles strictes en te basant EXCLUSIVEMENT sur ces données réelles et les consignes générales de sécurité.`;

    const response = await ai.models.generateContent({
      model: 'gemini-3.7-flash',
      contents: promptWithContext,
      config: {
        systemInstruction,
        temperature: 0.2,
      }
    });

    res.status(200).json({
      success: true,
      text: response.text || "Je n'ai pas pu formuler une analyse complète. Veuillez reformuler ou consulter la carte en direct.",
      sourceType: territorialContext?.activeIncidents?.length > 0 ? 'REAL_DATA' : 'SYSTEM_ANALYSIS',
      confidenceLevel: territorialContext?.activeIncidents?.length > 0 ? 'HIGH' : 'MODERATE'
    });
  } catch (err: any) {
    console.error("[Copilot API Error]:", err);
    res.status(500).json({ success: false, error: err?.message || "Erreur interne du copilote" });
  }
}
