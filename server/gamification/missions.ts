/**
 * Catalogue des missions et règles d'XP par les votes.
 * Fonctions pures (sans accès base) : faciles à vérifier et sans effet de bord.
 */

export type MissionKind = "daily" | "long" | "legendary";

export type MissionMetric =
  | "validationsToday"
  | "conversationsToday"
  | "summaryOpenToday"
  | "safetyToday"
  | "likesReceivedToday"
  | "likesReceived"
  | "validationsGiven"
  | "usageDays";

export interface MissionDef {
  id: string;
  kind: MissionKind;
  /** Les missions d'un même groupe ne sont jamais tirées ensemble le même jour (variété). */
  group?: string;
  title: string;
  description: string;
  metric: MissionMetric;
  target: number;
  xp: number;
  tokens: number;
  /** Requêtes bonus pour Raphaël (s'ajoutent aux 15 gratuites du jour, ne s'effacent pas à minuit) */
  requests: number;
}

export const MISSION_CATALOG: MissionDef[] = [
  // ---- Du jour (XP, et parfois des requêtes en plus pour Raphaël) ----
  { id: "d_vote2", kind: "daily", group: "vote", title: "Valider 2 signalements", description: "Confirme 2 signalements de ta zone avec un like.", metric: "validationsToday", target: 2, xp: 10, tokens: 0, requests: 0 },
  { id: "d_vote4", kind: "daily", group: "vote", title: "Valider 4 signalements", description: "Confirme 4 signalements de ta zone avec un like.", metric: "validationsToday", target: 4, xp: 15, tokens: 0, requests: 1 },
  { id: "d_vote6", kind: "daily", group: "vote", title: "Valider 6 signalements", description: "Confirme 6 signalements de ta zone avec un like.", metric: "validationsToday", target: 6, xp: 25, tokens: 0, requests: 2 },
  { id: "d_chat1", kind: "daily", group: "chat", title: "Parler à Raphaël", description: "Pose une question à Raphaël aujourd'hui.", metric: "conversationsToday", target: 1, xp: 5, tokens: 0, requests: 0 },
  { id: "d_chat3", kind: "daily", group: "chat", title: "Discuter avec Raphaël", description: "Échange 3 fois avec Raphaël aujourd'hui.", metric: "conversationsToday", target: 3, xp: 10, tokens: 0, requests: 0 },
  { id: "d_chat5", kind: "daily", group: "chat", title: "Grande discussion avec Raphaël", description: "Échange 5 fois avec Raphaël aujourd'hui.", metric: "conversationsToday", target: 5, xp: 15, tokens: 0, requests: 1 },
  { id: "d_summary", kind: "daily", group: "summary", title: "Lire le sommaire du jour", description: "Ouvre le Sommaire du jour dans le menu.", metric: "summaryOpenToday", target: 1, xp: 5, tokens: 0, requests: 1 },
  { id: "d_safety", kind: "daily", group: "safety", title: "Une vérification de sécurité", description: "Fais une vérification de sécurité avec Raphaël.", metric: "safetyToday", target: 1, xp: 10, tokens: 0, requests: 1 },
  { id: "d_recv1", kind: "daily", group: "received", title: "Être confirmé aujourd'hui", description: "Reçois au moins 1 confirmation d'un compte vérifié.", metric: "likesReceivedToday", target: 1, xp: 10, tokens: 0, requests: 2 },
  // ---- Longues (XP + requêtes, sans limite de temps) ----
  { id: "l_val10", kind: "long", title: "10 validations données", description: "Tu as confirmé 10 signalements d'autres citoyens.", metric: "validationsGiven", target: 10, xp: 20, tokens: 0, requests: 2 },
  { id: "l_recv5", kind: "long", title: "5 confirmations reçues", description: "5 comptes vérifiés ont confirmé tes publications.", metric: "likesReceived", target: 5, xp: 25, tokens: 0, requests: 2 },
  { id: "l_recv10", kind: "long", title: "10 confirmations reçues", description: "10 comptes vérifiés ont confirmé tes publications.", metric: "likesReceived", target: 10, xp: 50, tokens: 0, requests: 3 },
  { id: "l_days3", kind: "long", title: "3 jours avec Raphaël", description: "Tu as utilisé Raphaël pendant 3 jours différents.", metric: "usageDays", target: 3, xp: 15, tokens: 0, requests: 1 },
  { id: "l_days7", kind: "long", title: "7 jours avec Raphaël", description: "Tu as utilisé Raphaël pendant 7 jours différents.", metric: "usageDays", target: 7, xp: 30, tokens: 0, requests: 3 },
  { id: "l_days14", kind: "long", title: "14 jours avec Raphaël", description: "Tu as utilisé Raphaël pendant 14 jours différents.", metric: "usageDays", target: 14, xp: 50, tokens: 0, requests: 5 },
  { id: "l_recv25", kind: "long", title: "25 confirmations reçues", description: "25 comptes vérifiés ont confirmé tes publications.", metric: "likesReceived", target: 25, xp: 100, tokens: 0, requests: 5 },
  { id: "l_val50", kind: "long", title: "50 validations données", description: "Tu as confirmé 50 signalements d'autres citoyens.", metric: "validationsGiven", target: 50, xp: 60, tokens: 0, requests: 3 },
  { id: "l_val100", kind: "long", title: "100 validations données", description: "Tu as confirmé 100 signalements d'autres citoyens.", metric: "validationsGiven", target: 100, xp: 120, tokens: 0, requests: 5 },
  // ---- Rares et légendaires (les seules qui donnent des jetons, plus des requêtes) ----
  { id: "g_recv100", kind: "legendary", title: "Légende : 100 confirmations", description: "100 comptes vérifiés ont confirmé tes publications.", metric: "likesReceived", target: 100, xp: 100, tokens: 20, requests: 10 },
  { id: "g_days30", kind: "legendary", title: "Légende : 30 jours avec Raphaël", description: "30 jours différents d'utilisation de Raphaël.", metric: "usageDays", target: 30, xp: 100, tokens: 20, requests: 10 },
  { id: "g_val300", kind: "legendary", title: "Légende : 300 validations", description: "Tu as confirmé 300 signalements d'autres citoyens.", metric: "validationsGiven", target: 300, xp: 200, tokens: 30, requests: 15 },
  { id: "g_recv500", kind: "legendary", title: "Légende : 500 confirmations", description: "500 comptes vérifiés ont confirmé tes publications.", metric: "likesReceived", target: 500, xp: 300, tokens: 50, requests: 20 },
  { id: "g_recv1000", kind: "legendary", title: "Légende : 1000 confirmations", description: "1000 comptes vérifiés ont confirmé tes publications.", metric: "likesReceived", target: 1000, xp: 500, tokens: 100, requests: 50 },
];

export interface GamificationConfig {
  /** Interrupteur général : tant qu'il est faux, rien n'est calculé ni versé. */
  enabled: boolean;
  voteXp: {
    like: number;
    dislikePenalty: number;
    minContestors: number;
    dailyGainCap: number;
    dailyLossCap: number;
    /** Maximum de gains par jour venant d'un même votant vers un même auteur. */
    perVoterPerDay: number;
    /** Distance maximale (mètres) entre le votant et le lieu du signalement pour qu'une confirmation rapporte de l'XP. */
    onSiteRadiusM: number;
  };
  dailyMissionCount: number;
  tokenBudget: number;
  tokensGranted: number;
  missionOverrides: Record<string, { enabled?: boolean; xp?: number; tokens?: number; requests?: number }>;
  /** Missions ajoutées par le Fondateur (formulaire du Centre Fondateur). */
  customMissions: MissionDef[];
}

export const MISSION_METRIC_LABELS: Record<MissionMetric, string> = {
  validationsToday: "Validations données aujourd'hui",
  conversationsToday: "Échanges avec Raphaël aujourd'hui",
  summaryOpenToday: "Sommaire du jour ouvert aujourd'hui",
  safetyToday: "Vérifications de sécurité aujourd'hui",
  likesReceivedToday: "Confirmations reçues aujourd'hui",
  likesReceived: "Confirmations reçues (total)",
  validationsGiven: "Validations données (total)",
  usageDays: "Jours d'utilisation de Raphaël (total)",
};
const DAILY_METRICS: MissionMetric[] = ["validationsToday", "conversationsToday", "summaryOpenToday", "safetyToday", "likesReceivedToday"];
const CUMULATIVE_METRICS: MissionMetric[] = ["likesReceived", "validationsGiven", "usageDays"];
export const MAX_CUSTOM_MISSIONS = 30;

function cleanStr(v: unknown, max: number): string {
  return String(v ?? "").replace(/[\u0000-\u001f\u007f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
}

/** Valide une mission écrite par le Fondateur (null si elle est incohérente). */
export function sanitizeCustomMission(raw: any, idHint?: string): MissionDef | null {
  if (!raw || typeof raw !== "object") return null;
  const kind = raw.kind as MissionKind;
  if (!["daily", "long", "legendary"].includes(kind)) return null;
  const metric = raw.metric as MissionMetric;
  const allowed = kind === "daily" ? DAILY_METRICS : CUMULATIVE_METRICS;
  if (!allowed.includes(metric)) return null; // du jour = mesure du jour ; longue/légendaire = total cumulé
  const title = cleanStr(raw.title, 60);
  if (title.length < 3) return null;
  const id = /^c_[a-z0-9]{4,24}$/.test(String(idHint || raw.id || "")) ? String(idHint || raw.id) : null;
  if (!id) return null;
  return {
    id,
    kind,
    group: kind === "daily" ? metric : undefined,
    title,
    description: cleanStr(raw.description, 160),
    metric,
    target: num(raw.target, 1, 100000, 1),
    xp: num(raw.xp, 0, 1000, 0),
    tokens: kind === "legendary" ? num(raw.tokens, 0, 1000, 0) : 0,
    requests: num(raw.requests, 0, 200, 0),
  };
}

/** Catalogue complet : missions d'origine + missions ajoutées par le Fondateur. */
export function allMissions(cfg: GamificationConfig): MissionDef[] {
  return [...MISSION_CATALOG, ...(cfg.customMissions || [])];
}

export const DEFAULT_GAMIFICATION_CONFIG: GamificationConfig = {
  enabled: true,
  voteXp: { like: 5, dislikePenalty: 10, minContestors: 3, dailyGainCap: 50, dailyLossCap: 30, perVoterPerDay: 2, onSiteRadiusM: 500 },
  dailyMissionCount: 3,
  tokenBudget: 2000,
  tokensGranted: 0,
  missionOverrides: {},
  customMissions: [],
};

function num(v: unknown, min: number, max: number, fallback: number): number {
  const n = Math.round(Number(v));
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

/** Nettoie la configuration lue en base (valeurs bornées, rien d'inattendu). */
export function normalizeGamificationConfig(raw: any): GamificationConfig {
  const d = DEFAULT_GAMIFICATION_CONFIG;
  const v = raw?.voteXp || {};
  const overrides: GamificationConfig["missionOverrides"] = {};
  const customMissions: MissionDef[] = [];
  if (Array.isArray(raw?.customMissions)) {
    for (const c of raw.customMissions.slice(0, MAX_CUSTOM_MISSIONS)) {
      const m = sanitizeCustomMission(c);
      if (m && !customMissions.some(x => x.id === m.id)) customMissions.push(m);
    }
  }
  const known = new Set([...MISSION_CATALOG.map(m => m.id), ...customMissions.map(m => m.id)]);
  if (raw?.missionOverrides && typeof raw.missionOverrides === "object") {
    for (const [id, o] of Object.entries<any>(raw.missionOverrides)) {
      if (!known.has(id) || !o || typeof o !== "object") continue;
      overrides[id] = {
        ...(typeof o.enabled === "boolean" ? { enabled: o.enabled } : {}),
        ...(o.xp !== undefined ? { xp: num(o.xp, 0, 1000, 0) } : {}),
        ...(o.tokens !== undefined ? { tokens: num(o.tokens, 0, 1000, 0) } : {}),
        ...(o.requests !== undefined ? { requests: num(o.requests, 0, 200, 0) } : {}),
      };
    }
  }
  return {
    // Ouvert par défaut : seul un « false » écrit par le Fondateur le ferme.
    enabled: raw?.enabled === false ? false : true,
    voteXp: {
      like: num(v.like, 0, 50, d.voteXp.like),
      dislikePenalty: num(v.dislikePenalty, 0, 100, d.voteXp.dislikePenalty),
      minContestors: num(v.minContestors, 1, 20, d.voteXp.minContestors),
      dailyGainCap: num(v.dailyGainCap, 0, 500, d.voteXp.dailyGainCap),
      dailyLossCap: num(v.dailyLossCap, 0, 500, d.voteXp.dailyLossCap),
      perVoterPerDay: num(v.perVoterPerDay, 1, 20, d.voteXp.perVoterPerDay),
      onSiteRadiusM: num(v.onSiteRadiusM, 50, 5000, d.voteXp.onSiteRadiusM),
    },
    dailyMissionCount: num(raw?.dailyMissionCount, 1, 5, d.dailyMissionCount),
    tokenBudget: num(raw?.tokenBudget, 0, 10_000_000, d.tokenBudget),
    tokensGranted: num(raw?.tokensGranted, 0, 100_000_000, 0),
    missionOverrides: overrides,
    customMissions,
  };
}

/** Mission avec les réglages du Fondateur appliqués (null si désactivée). */
export function effectiveMission(def: MissionDef, cfg: GamificationConfig): MissionDef | null {
  const o = cfg.missionOverrides[def.id];
  if (o?.enabled === false) return null;
  const tokens = def.kind === "legendary" ? (o?.tokens ?? def.tokens) : 0; // jetons : seulement pour les légendaires
  return { ...def, xp: o?.xp ?? def.xp, tokens, requests: o?.requests ?? def.requests ?? 0 };
}

function hash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Tire les missions du jour : même résultat toute la journée, différent d'un jour à l'autre, jamais deux du même groupe. */
export function pickDailyMissions(dateStr: string, cfg: GamificationConfig): MissionDef[] {
  const pool = allMissions(cfg).filter(m => m.kind === "daily")
    .map(m => effectiveMission(m, cfg))
    .filter((m): m is MissionDef => m !== null);
  const groups = new Map<string, MissionDef[]>();
  for (const m of pool) {
    const g = m.group || m.id;
    groups.set(g, [...(groups.get(g) || []), m]);
  }
  const groupNames = [...groups.keys()].sort((a, b) => hash(`${dateStr}:${a}`) - hash(`${dateStr}:${b}`));
  return groupNames.slice(0, cfg.dailyMissionCount).map(g => {
    const list = groups.get(g)!;
    return list[hash(`${dateStr}:v:${g}`) % list.length];
  });
}

export interface MetricsSnapshot {
  validationsToday: number;
  conversationsToday: number;
  summaryOpenToday: number;
  safetyToday: number;
  likesReceivedToday: number;
  likesReceived: number;
  validationsGiven: number;
  usageDays: number;
}

export function metricValue(snapshot: MetricsSnapshot, metric: MissionMetric): number {
  return Number((snapshot as any)[metric]) || 0;
}
