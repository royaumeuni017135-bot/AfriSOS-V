/**
 * Règles de la maintenance (immédiate ou programmée). Module pur : partagé par l'appli et le serveur.
 * - Immédiate : maintenanceMode = true (un « retour prévu » peut s'afficher, il n'est pas imposé).
 * - Programmée : maintenanceStartAt / maintenanceEndAt (dates ISO) : la maintenance est réellement active entre les deux.
 */
export interface MaintenanceConfig {
  maintenanceMode?: boolean;
  maintenanceStartAt?: string | null;
  maintenanceEndAt?: string | null;
}

export function parseIso(v: unknown): number | null {
  if (typeof v !== 'string' || !v) return null;
  const t = Date.parse(v);
  return Number.isFinite(t) ? t : null;
}

export function getSchedule(cfg: MaintenanceConfig | null | undefined): { start: number; end: number } | null {
  const start = parseIso(cfg?.maintenanceStartAt);
  const end = parseIso(cfg?.maintenanceEndAt);
  if (start === null || end === null || end <= start) return null;
  return { start, end };
}

export function isMaintenanceActive(cfg: MaintenanceConfig | null | undefined, nowMs: number): boolean {
  if (cfg?.maintenanceMode === true) return true;
  const s = getSchedule(cfg);
  return !!s && nowMs >= s.start && nowMs < s.end;
}

/** Prochaine échéance utile (début ou fin) pour armer un minuteur ; null s'il n'y en a pas. */
export function nextBoundary(cfg: MaintenanceConfig | null | undefined, nowMs: number): number | null {
  const s = getSchedule(cfg);
  if (!s) return null;
  if (nowMs < s.start) return s.start;
  if (nowMs < s.end) return s.end;
  return null;
}

export type ScheduleCheck = { ok: true; startAt: string; endAt: string } | { ok: false; error: string };

/** Valide une programmation : fin après le début, fin dans le futur, durée max 14 jours, début dans les 90 jours. */
export function validateSchedule(startAt: unknown, endAt: unknown, nowMs: number): ScheduleCheck {
  const s = parseIso(startAt);
  const e = parseIso(endAt);
  if (s === null || e === null) return { ok: false, error: 'Dates invalides.' };
  if (e <= s) return { ok: false, error: 'La fin doit être après le début.' };
  if (e <= nowMs) return { ok: false, error: 'La fin est déjà passée.' };
  if (e - s > 14 * 86400000) return { ok: false, error: 'Durée maximale : 14 jours.' };
  if (s - nowMs > 90 * 86400000) return { ok: false, error: 'Début trop lointain (90 jours maximum).' };
  return { ok: true, startAt: new Date(s).toISOString(), endAt: new Date(e).toISOString() };
}

/** « 1 h 12 min », « 45 min », « 30 s » */
export function formatRemaining(ms: number): string {
  const total = Math.max(0, Math.round(ms / 1000));
  const d = Math.floor(total / 86400);
  const h = Math.floor((total % 86400) / 3600);
  const m = Math.floor((total % 3600) / 60);
  const sec = total % 60;
  if (d > 0) return `${d} j ${h} h`;
  if (h > 0) return `${h} h ${String(m).padStart(2, '0')} min`;
  if (m > 0) return `${m} min`;
  return `${sec} s`;
}

/** Cache local du dernier état connu (affichage immédiat au démarrage, avant la réponse du serveur). */
export const MAINTENANCE_CACHE_KEY = 'afrisos_maintenance_cache_v1';

export function readMaintenanceCache(): (MaintenanceConfig & { maintenanceMessage?: string }) | null {
  try {
    const raw = localStorage.getItem(MAINTENANCE_CACHE_KEY);
    if (!raw) return null;
    const p = JSON.parse(raw);
    if (!p || typeof p !== 'object') return null;
    return {
      maintenanceMode: p.maintenanceMode === true,
      maintenanceStartAt: typeof p.maintenanceStartAt === 'string' ? p.maintenanceStartAt : null,
      maintenanceEndAt: typeof p.maintenanceEndAt === 'string' ? p.maintenanceEndAt : null,
      maintenanceMessage: typeof p.maintenanceMessage === 'string' ? p.maintenanceMessage : undefined,
    };
  } catch { return null; }
}

export function writeMaintenanceCache(cfg: MaintenanceConfig & { maintenanceMessage?: string }): void {
  try {
    localStorage.setItem(MAINTENANCE_CACHE_KEY, JSON.stringify({
      maintenanceMode: cfg.maintenanceMode === true,
      maintenanceStartAt: cfg.maintenanceStartAt ?? null,
      maintenanceEndAt: cfg.maintenanceEndAt ?? null,
      maintenanceMessage: cfg.maintenanceMessage ?? '',
    }));
  } catch { /* stockage indisponible */ }
}
