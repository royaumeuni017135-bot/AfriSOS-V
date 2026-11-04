/**
 * Utilitaires partagés et sans dépendance circulaire pour le calcul du temps relatif ("À l'instant", "Il y a X min", "Il y a X h", "Il y a X j").
 */

export function parseTimestampToMs(input: any): number | null {
  if (input === null || input === undefined || input === '') return null;
  if (typeof input === 'number') {
    if (!Number.isFinite(input) || input <= 0) return null;
    return input < 1e11 ? input * 1000 : input;
  }
  if (input instanceof Date) {
    const t = input.getTime();
    return Number.isFinite(t) && t > 0 ? t : null;
  }
  if (typeof input === 'object') {
    if (typeof input.toMillis === 'function') {
      const t = input.toMillis();
      return Number.isFinite(t) && t > 0 ? t : null;
    }
    if (typeof input.toDate === 'function') {
      const d = input.toDate();
      const t = d instanceof Date ? d.getTime() : NaN;
      return Number.isFinite(t) && t > 0 ? t : null;
    }
    const secs = typeof input.seconds === 'number'
      ? input.seconds
      : (typeof input._seconds === 'number' ? input._seconds : null);
    if (secs !== null && Number.isFinite(secs)) {
      const nanos = typeof input.nanoseconds === 'number'
        ? input.nanoseconds
        : (typeof input._nanoseconds === 'number' ? input._nanoseconds : 0);
      return secs * 1000 + Math.floor(nanos / 1e6);
    }
  }
  if (typeof input === 'string') {
    const trimmed = input.trim();
    if (!trimmed) return null;
    if (/^\d+$/.test(trimmed)) {
      const num = Number(trimmed);
      if (Number.isFinite(num) && num > 0) {
        return num < 1e11 ? num * 1000 : num;
      }
    }
    const t = new Date(trimmed).getTime();
    return Number.isFinite(t) && t > 0 ? t : null;
  }
  return null;
}

export function formatTimeAgo(input: any, nowMs: number = Date.now()): string {
  const timeMs = parseTimestampToMs(input);
  if (timeMs === null) return "À l'instant";

  const diffMs = nowMs - timeMs;
  if (!Number.isFinite(diffMs) || diffMs < 0) return "À l'instant";

  const diffMins = Math.floor(diffMs / (1000 * 60));

  if (diffMins < 1) return "À l'instant";
  if (diffMins < 60) return `Il y a ${diffMins} min`;

  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) return `Il y a ${diffHours} h`;

  const diffDays = Math.floor(diffHours / 24);
  return `Il y a ${diffDays} j`;
}

export function getNotificationTimeAgo(
  notif: { id?: string; createdAt?: any; timestamp?: any; timeAgo?: string } | null | undefined,
  nowMs: number = Date.now()
): string {
  if (!notif) return "À l'instant";
  const directMs = parseTimestampToMs(notif.createdAt) ?? parseTimestampToMs((notif as any).timestamp);
  if (directMs !== null) {
    return formatTimeAgo(directMs, nowMs);
  }
  if (typeof notif.id === 'string') {
    const match = notif.id.match(/^notif_(\d{10,15})(?:_|$)/);
    if (match) {
      const idMs = parseTimestampToMs(Number(match[1]));
      if (idMs !== null) {
        return formatTimeAgo(idMs, nowMs);
      }
    }
  }
  return notif.timeAgo || "À l'instant";
}
