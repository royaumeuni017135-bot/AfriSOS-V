import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI } from "@google/genai";

const app = express();
const PORT = 3000;

app.use(express.json({ limit: "10mb" }));

// Lazy initialization of Gemini client
let aiClient: GoogleGenAI | null = null;
function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return null;
  }
  if (!aiClient) {
    aiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        }
      }
    });
  }
  return aiClient;
}

// Health check endpoint
app.get("/api/health", (_req, res) => {
  res.json({
    status: "ok",
    service: "AfriSOS Territorial Intelligence Server",
    version: "2.2.0",
    geminiAvailable: Boolean(process.env.GEMINI_API_KEY)
  });
});

// AfriSOS Copilot Territorial Intelligence API Endpoint
app.post("/api/copilot/query", async (req, res) => {
  try {
    const { prompt, conversationHistory, territorialContext, userLocation, selectedCity } = req.body;

    if (!prompt || typeof prompt !== 'string') {
      res.status(400).json({ error: "Le paramètre 'prompt' est requis." });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      // Return flag so client deterministic engine handles it seamlessly
      res.status(200).json({
        success: false,
        useLocalEngine: true,
        reason: "GEMINI_API_KEY non configurée. Bascule automatique sur le moteur souverain local AfriSOS."
      });
      return;
    }

    // Build grounded territorial security prompt
    const systemInstruction = `Tu es AfriSOS Copilot 2.0, l'Assistant Souverain d'Intelligence Territoriale et de Sécurité Citoyenne pour l'Afrique (focus principal : ${selectedCity?.name || 'Abidjan, Côte d\'Ivoire'}).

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
      model: "gemini-3.7-flash",
      contents: promptWithContext,
      config: {
        systemInstruction,
        temperature: 0.2, // Low temperature for high factual accuracy
      }
    });

    const responseText = response.text || "Je n'ai pas pu formuler une analyse complète. Veuillez reformuler ou consulter la carte en direct.";

    res.json({
      success: true,
      text: responseText,
      sourceType: territorialContext?.activeIncidents?.length > 0 ? 'REAL_DATA' : 'SYSTEM_ANALYSIS',
      confidenceLevel: territorialContext?.activeIncidents?.length > 0 ? 'HIGH' : 'MODERATE'
    });
  } catch (error: any) {
    console.error("[Copilot API Error]:", error);
    res.status(500).json({
      success: false,
      useLocalEngine: true,
      error: error?.message || "Erreur lors de l'exécution de l'analyse IA."
    });
  }
});

// Vite middleware & Static serving
async function startServer() {
  // Explicit PWA headers middleware
  app.get("/sw.js", (_req, res, next) => {
    res.setHeader("Content-Type", "application/javascript");
    res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
    res.setHeader("Service-Worker-Allowed", "/");
    next();
  });

  app.get("/manifest.json", (_req, res, next) => {
    res.setHeader("Content-Type", "application/manifest+json");
    res.setHeader("Cache-Control", "public, max-age=3600");
    next();
  });

  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath, {
      setHeaders: (res, path) => {
        if (path.endsWith('sw.js')) {
          res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
          res.setHeader('Service-Worker-Allowed', '/');
        }
      }
    }));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`AfriSOS Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
