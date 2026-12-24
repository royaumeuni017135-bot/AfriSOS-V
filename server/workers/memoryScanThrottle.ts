/**
 * Évite de relire toutes les mémoires de Raphaël toutes les 15 min pour les MÊMES incidents critiques.
 * Aucune alerte n'est retardée : un NOUVEL incident critique déclenche immédiatement un passage complet,
 * et le passage complet est refait au plus tard après le délai anti-flood (3 h), comme avant.
 */
export const MEMORY_SCAN_REPEAT_MS = 3 * 60 * 60 * 1000;
export function shouldScanRaphaelMemory(
  activeIncidentIds: string[],
  last: { ids: Set<string>; at: number } | null,
  nowMs: number
): boolean {
  if (!last) return true;
  if (nowMs - last.at >= MEMORY_SCAN_REPEAT_MS) return true;
  return activeIncidentIds.some((id) => !last.ids.has(id));
}
