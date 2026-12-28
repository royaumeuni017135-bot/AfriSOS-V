/**
 * Notifications d'incitation : messages courts envoyés au fil de la journée à chaque utilisateur
 * (push déjà autorisé sur son téléphone) pour donner envie de rouvrir l'application.
 * Le contenu des messages et les réglages d'envoi sont entièrement gérés par le Fondateur.
 */

export type EngagementCategory = 'securite' | 'utile' | 'communaute';

export const ENGAGEMENT_CATEGORIES: { id: EngagementCategory; label: string; icon: string }[] = [
  { id: 'securite', label: 'Sécurité / vigilance', icon: '🛡️' },
  { id: 'utile', label: 'Utile au quotidien', icon: '💡' },
  { id: 'communaute', label: 'Communauté / lien social', icon: '👨‍👩‍👧' },
];

export interface EngagementMessage {
  id: string;
  category: EngagementCategory;
  title: string;
  body: string;
  active: boolean;
  order: number;
  updatedAt?: string;
}

export interface EngagementSettings {
  enabled: boolean;
  /** Nombre minimum et maximum de notifications envoyées par jour et par utilisateur (tiré au sort entre les deux chaque jour). */
  minPerDay: number;
  maxPerDay: number;
  /** Heures de silence (format "HH:mm"), aucune notification n'est programmée dans cette plage. */
  quietStart: string;
  quietEnd: string;
  /** Écart minimum en minutes entre deux notifications du même utilisateur dans la même journée. */
  minGapMinutes: number;
  updatedAt?: string;
}

export const DEFAULT_ENGAGEMENT_SETTINGS: EngagementSettings = {
  enabled: false, // désactivé par défaut : le Fondateur active une fois le contenu relu
  minPerDay: 3,
  maxPerDay: 5,
  quietStart: '23:00',
  quietEnd: '06:00',
  minGapMinutes: 90,
};

const text = (v: unknown, max: number) => String(v ?? '').replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);

export function sanitizeEngagementMessage(raw: any): { ok: true; value: Omit<EngagementMessage, 'id' | 'updatedAt'> } | { ok: false; error: string } {
  const category = ['securite', 'utile', 'communaute'].includes(String(raw?.category)) ? raw.category : null;
  if (!category) return { ok: false, error: 'Choisis une catégorie.' };
  const title = text(raw?.title, 80);
  if (title.length < 3) return { ok: false, error: 'Le titre est trop court.' };
  const body = text(raw?.body, 180);
  if (body.length < 3) return { ok: false, error: 'Le message est trop court.' };
  const order = Math.min(9999, Math.max(0, Math.round(Number(raw?.order)) || 0));
  return { ok: true, value: { category, title, body, active: raw?.active !== false, order } };
}

export function sanitizeEngagementSettings(raw: any): EngagementSettings {
  const hhmm = (v: unknown, fallback: string) => (/^\d{2}:\d{2}$/.test(String(v || '')) ? String(v) : fallback);
  const minPerDay = Math.min(15, Math.max(1, Math.round(Number(raw?.minPerDay)) || DEFAULT_ENGAGEMENT_SETTINGS.minPerDay));
  const maxPerDayRaw = Math.min(20, Math.max(1, Math.round(Number(raw?.maxPerDay)) || DEFAULT_ENGAGEMENT_SETTINGS.maxPerDay));
  const maxPerDay = Math.max(minPerDay, maxPerDayRaw);
  const minGapMinutes = Math.min(360, Math.max(10, Math.round(Number(raw?.minGapMinutes)) || DEFAULT_ENGAGEMENT_SETTINGS.minGapMinutes));
  return {
    enabled: raw?.enabled === true,
    minPerDay,
    maxPerDay,
    quietStart: hhmm(raw?.quietStart, DEFAULT_ENGAGEMENT_SETTINGS.quietStart),
    quietEnd: hhmm(raw?.quietEnd, DEFAULT_ENGAGEMENT_SETTINGS.quietEnd),
    minGapMinutes,
  };
}

const toMinutes = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};

/**
 * Construit la liste des créneaux "minutes depuis minuit" autorisés dans une journée de 1440 minutes,
 * en retirant la plage de silence (qui peut traverser minuit, ex: 23:00 -> 06:00).
 */
function allowedWindows(settings: EngagementSettings): Array<[number, number]> {
  const start = toMinutes(settings.quietStart);
  const end = toMinutes(settings.quietEnd);
  if (start === end) return [[0, 1440]]; // pas de silence configuré
  if (start < end) {
    // Le silence est une plage simple à l'intérieur de la journée (rare) : la fenêtre autorisée est le complément.
    const windows: Array<[number, number]> = [[0, start], [end, 1440]];
    return windows.filter(([a, b]) => b > a);
  }
  // Cas normal : silence la nuit (ex: 23:00 -> 06:00), fenêtre autorisée = [end, start] le jour même.
  const windows: Array<[number, number]> = [[end, start]];
  return windows.filter(([a, b]) => b > a);
}

/**
 * Tire au sort N horaires (en minutes depuis minuit) dans la journée, espacés d'au moins minGapMinutes,
 * en dehors des heures de silence. rng() doit renvoyer un nombre dans [0, 1[ (Math.random par défaut).
 */
export function computeDailySchedule(settings: EngagementSettings, count: number, rng: () => number = Math.random): number[] {
  const windows = allowedWindows(settings);
  const totalAllowed = windows.reduce((s, [a, b]) => s + (b - a), 0);
  if (totalAllowed <= 0 || count <= 0) return [];
  const maxAttempts = count * 40;
  const picked: number[] = [];
  let attempts = 0;
  while (picked.length < count && attempts < maxAttempts) {
    attempts++;
    let r = rng() * totalAllowed;
    let t = -1;
    for (const [a, b] of windows) {
      const span = b - a;
      if (r < span) { t = a + r; break; }
      r -= span;
    }
    if (t < 0) continue;
    const ok = picked.every(p => Math.abs(p - t) >= settings.minGapMinutes);
    if (ok) picked.push(t);
  }
  // Si l'espacement demandé est trop grand pour caser "count" créneaux, on renvoie ceux qu'on a pu placer,
  // triés par ordre chronologique.
  return picked.sort((a, b) => a - b);
}

export const minutesToHHMM = (mins: number) => {
  const h = Math.floor(((mins % 1440) + 1440) % 1440 / 60);
  const m = Math.round(mins % 60);
  return `${String(h).padStart(2, '0')}:${String(((m % 60) + 60) % 60).padStart(2, '0')}`;
};
