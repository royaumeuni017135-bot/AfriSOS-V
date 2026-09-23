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
    const { message, history, userContext } = body || {};

    if (!message || typeof message !== 'string') {
      res.status(400).json({ error: "Message is required" });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({ error: "AI service not configured" });
      return;
    }

    const systemInstruction = `Tu es le Copilote d'urgence et d'intelligence territoriale AfriSOS. Tu assistes les citoyens et sentinelles en Afrique de l'Ouest avec clarté, concision et professionnalisme.`;

    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: [
        ...(Array.isArray(history) ? history : []),
        { role: 'user', parts: [{ text: `Context: ${JSON.stringify(userContext || {})}\n\nMessage: ${message}` }] }
      ],
      config: {
        systemInstruction,
        temperature: 0.3,
      }
    });

    res.status(200).json({
      text: response.text || "Réponse non disponible.",
      timestamp: new Date().toISOString()
    });
  } catch (err: any) {
    console.error("[Copilot API Error]:", err);
    res.status(500).json({ error: err?.message || "Erreur interne du copilote" });
  }
}
