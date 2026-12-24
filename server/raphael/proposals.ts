import { publicErrorMessage } from "../security/publicError";
import type { Express, Request, Response } from "express";

/**
 * Propositions de Raphaël : Raphaël lit un échantillon récent (déjà nettoyé) de ses échanges, puis PROPOSE des améliorations.
 * Rien n'est appliqué automatiquement : le Fondateur accepte ou refuse, et une proposition acceptée devient une tâche validée.
 */
export type ProposalType = "skill" | "price" | "answer" | "other";
export interface ParsedProposal { type: ProposalType; title: string; detail: string; reason: string }

const TYPES: ProposalType[] = ["skill", "price", "answer", "other"];
const MAX_PER_RUN = 5;
const COOLDOWN_MS = 10 * 60 * 1000;
const clip = (v: unknown, n: number) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, n);

export function buildProposalPrompt(logs: Array<{ q: string; a: string }>, skillTitles: string[]): string {
  const sample = logs.map((l, i) => `${i + 1}. Question : ${clip(l.q, 200)}\n   Réponse : ${clip(l.a, 200)}`).join("\n");
  return [
    "Tu es Raphaël, l'assistant de l'application citoyenne AfriSOS. Tu relis un échantillon récent de tes échanges (anonymes) pour proposer des améliorations à ton propre développement.",
    "Tu ne peux PAS modifier ton code : tu fais des propositions que le Fondateur validera ou refusera.",
    skillTitles.length ? `Compétences que tu as déjà : ${skillTitles.slice(0, 60).join(", ")}.` : "",
    "Échantillon :",
    sample || "(aucun échange récent)",
    "",
    `Propose au maximum ${MAX_PER_RUN} améliorations concrètes et utiles aux citoyens. Réponds UNIQUEMENT par un tableau JSON, sans texte autour, de la forme :`,
    '[{"type":"skill|price|answer|other","title":"titre court","detail":"ce qu\'il faut faire, en 1 à 3 phrases","reason":"pourquoi, d\'après l\'échantillon"}]',
    "Types : skill = nouvelle compétence ou amélioration d'une compétence ; price = ajuster un prix ou une limite ; answer = corriger ou améliorer un type de réponse ; other = le reste.",
    "N'invente pas de faits. Ne propose rien qui touche à la sécurité physique des personnes sans validation humaine. Ne cite aucune donnée personnelle.",
  ].filter(Boolean).join("\n");
}

export function parseProposals(text: string): ParsedProposal[] {
  const raw = String(text || "");
  const start = raw.indexOf("[");
  const end = raw.lastIndexOf("]");
  if (start < 0 || end <= start) return [];
  let arr: any;
  try { arr = JSON.parse(raw.slice(start, end + 1)); } catch { return []; }
  if (!Array.isArray(arr)) return [];
  const out: ParsedProposal[] = [];
  for (const it of arr) {
    if (!it || typeof it !== "object") continue;
    const title = clip(it.title, 120);
    const detail = clip(it.detail, 600);
    if (!title || !detail) continue;
    const type: ProposalType = TYPES.includes(it.type) ? it.type : "other";
    out.push({ type, title, detail, reason: clip(it.reason, 400) });
    if (out.length >= MAX_PER_RUN) break;
  }
  return out;
}

interface Deps {
  getAdminDb: () => any;
  verifyFounderAuth: (req: Request) => Promise<{ authorized: boolean; uid?: string; email?: string; error?: string }>;
  getGeminiClient: () => any;
  skillTitles?: () => string[];
}

export function registerRaphaelProposalRoutes(app: Express, deps: Deps) {
  const col = () => deps.getAdminDb().collection("raphaelProposals");

  app.get("/api/admin/raphael/proposals", async (req: Request, res: Response) => {
    const auth = await deps.verifyFounderAuth(req);
    if (!auth.authorized) return res.status(403).json({ success: false, error: "FORBIDDEN" });
    try {
      const snap = await col().get();
      const items = snap.docs.map((d: any) => ({ id: d.id, ...d.data() }))
        .sort((a: any, b: any) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")))
        .slice(0, 200);
      return res.json({ success: true, items });
    } catch (e: any) {
      return res.status(500).json({ success: false, error: publicErrorMessage(e, "Erreur serveur.") });
    }
  });

  app.post("/api/admin/raphael/proposals/generate", async (req: Request, res: Response) => {
    const auth = await deps.verifyFounderAuth(req);
    if (!auth.authorized) return res.status(403).json({ success: false, error: "FORBIDDEN" });
    try {
      const db = deps.getAdminDb();
      const metaRef = db.collection("raphaelProposalMeta").doc("state");
      const meta = await metaRef.get();
      const last = meta.exists ? Number(meta.data()?.lastRunAt || 0) : 0;
      if (Date.now() - last < COOLDOWN_MS) {
        return res.status(429).json({ success: false, error: "Raphaël vient de faire des propositions. Réessaie dans quelques minutes." });
      }
      const ai = deps.getGeminiClient();
      if (!ai) return res.status(503).json({ success: false, error: "L'intelligence de Raphaël n'est pas disponible pour le moment." });

      await metaRef.set({ lastRunAt: Date.now() }, { merge: true });
      const logsSnap = await db.collection("raphael_logs").orderBy("timestamp", "desc").limit(60).get();
      const logs = logsSnap.docs
        .map((d: any) => d.data())
        .filter((l: any) => l && l.userMessage && l.raphaelResponse && l.source !== "emergency")
        .map((l: any) => ({ q: String(l.userMessage), a: String(l.raphaelResponse) }));

      const prompt = buildProposalPrompt(logs, deps.skillTitles ? deps.skillTitles() : []);
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 25000);
      let text = "";
      try {
        const r = await ai.models.generateContent({
          model: "gemini-3.8-flash",
          contents: prompt,
          config: { abortSignal: controller.signal, systemInstruction: "Tu proposes des améliorations pour AfriSOS. Tu réponds uniquement en JSON valide." },
        });
        text = String(r?.text || "");
      } finally { clearTimeout(timer); }

      const proposals = parseProposals(text);
      if (!proposals.length) return res.json({ success: true, created: 0, message: "Raphaël n'a pas de proposition pour le moment." });

      const now = new Date().toISOString();
      const batch = db.batch();
      proposals.forEach((p, i) => {
        const id = `prop_${Date.now()}_${i}`;
        batch.set(col().doc(id), { ...p, status: "PENDING", source: "raphael", createdAt: now });
      });
      await batch.commit();
      return res.json({ success: true, created: proposals.length });
    } catch (e: any) {
      console.error("[raphael-proposals] generate", e?.message || e);
      return res.status(500).json({ success: false, error: "Impossible de générer les propositions maintenant." });
    }
  });

  app.post("/api/admin/raphael/proposals/:id/decision", async (req: Request, res: Response) => {
    const auth = await deps.verifyFounderAuth(req);
    if (!auth.authorized) return res.status(403).json({ success: false, error: "FORBIDDEN" });
    const id = String(req.params.id || "");
    const decision = req.body?.decision;
    if (!/^prop_[A-Za-z0-9_]+$/.test(id) || (decision !== "APPROVED" && decision !== "REJECTED" && decision !== "DONE")) {
      return res.status(400).json({ success: false, error: "Demande invalide." });
    }
    try {
      const ref = col().doc(id);
      const snap = await ref.get();
      if (!snap.exists) return res.status(404).json({ success: false, error: "Proposition introuvable." });
      await ref.set({ status: decision, decidedAt: new Date().toISOString(), decidedBy: auth.email || auth.uid || "fondateur", note: clip(req.body?.note, 300) }, { merge: true });
      return res.json({ success: true });
    } catch (e: any) {
      return res.status(500).json({ success: false, error: publicErrorMessage(e, "Erreur serveur.") });
    }
  });
}
