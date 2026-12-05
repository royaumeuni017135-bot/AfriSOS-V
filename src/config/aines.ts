/** Pack Aînés : un « Je vais bien » par jour ; si un parent ne répond pas, la famille est prévenue. Prix NETS (+5 % de frais au paiement). */
export interface AinesOption { id: 'AINES_30D'; days: number; label: string; netXof: number }
export const AINES_OPTIONS: AinesOption[] = [{ id: 'AINES_30D', days: 30, label: 'Pack Aînés 30 jours', netXof: 1500 }];
export function findAinesOption(id: unknown): AinesOption | null {
  return AINES_OPTIONS.find((o) => o.id === id) || null;
}
