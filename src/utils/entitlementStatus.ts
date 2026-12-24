/** Un droit daté (Pass Trajet, Pack Aînés…) est actif tant que sa date de fin n'est pas passée. */
export function isEntitlementActive(data: any, nowMs: number = Date.now()): boolean {
  const exp = Date.parse(String(data?.expiresAt || ''));
  return Number.isFinite(exp) && exp > nowMs;
}
