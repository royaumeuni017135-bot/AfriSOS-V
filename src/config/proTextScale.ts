// Taille du texte de l'Espace Pro (choix personnel : chacun voit à sa manière)
export type ProTextScale = 'normal' | 'large' | 'xlarge';
export const DEFAULT_PRO_TEXT_SCALE: ProTextScale = 'normal';
export const PRO_TEXT_SCALE_OPTIONS: Array<{ id: ProTextScale; label: string; zoom: number }> = [
  { id: 'normal', label: 'Normal', zoom: 1 },
  { id: 'large', label: 'Grand', zoom: 1.15 },
  { id: 'xlarge', label: 'Très grand', zoom: 1.3 },
];
export function normalizeProTextScale(raw: unknown): ProTextScale {
  return PRO_TEXT_SCALE_OPTIONS.some(o => o.id === raw) ? (raw as ProTextScale) : DEFAULT_PRO_TEXT_SCALE;
}
export function proTextZoom(scale: ProTextScale): number {
  return PRO_TEXT_SCALE_OPTIONS.find(o => o.id === scale)?.zoom ?? 1;
}
