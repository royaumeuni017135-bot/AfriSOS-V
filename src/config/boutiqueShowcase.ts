/** Vitrine de la Boutique : bandeau et articles « tendance » que le Fondateur pilote depuis la Boutique elle-même. */
export const SHOWCASE_DOC = { collection: 'appSettings', id: 'boutiqueShowcase' } as const;

export type ShowcaseTarget = 'tokens' | 'avatars' | 'style' | 'raphael' | 'watcher' | 'wheel' | 'sentinel_number' | 'pack' | 'offers' | 'manage';

export const SHOWCASE_TARGETS: Array<{ id: ShowcaseTarget; label: string }> = [
  { id: 'tokens', label: 'Acheter des jetons' },
  { id: 'avatars', label: 'Boutique Avatars' },
  { id: 'style', label: 'Boutique Style' },
  { id: 'raphael', label: 'Boutique Raphaël' },
  { id: 'watcher', label: 'Numéro de Veilleur' },
  { id: 'wheel', label: 'Roue à jetons' },
  { id: 'sentinel_number', label: 'Numéro Sentinelle' },
  { id: 'pack', label: 'Pack Sécurité' },
  { id: 'offers', label: 'Offres & abonnements' },
  { id: 'manage', label: 'Gérer mes abonnements' }
];

export interface ShowcaseItem {
  id: string;
  title: string;
  subtitle: string;
  tag: string;
  imageUrl: string;
  target: ShowcaseTarget;
  /** Couleur du titre (#RRGGBB), facultative. */
  textColor?: string;
}

export interface Showcase {
  bannerTitle: string;
  bannerText: string;
  items: ShowcaseItem[];
  /** Image de chaque rayon (adresse https), choisie par le Fondateur. */
  tileImages: Partial<Record<ShowcaseTarget, string>>;
}

export const MAX_SHOWCASE_ITEMS = 8;
export const DEFAULT_SHOWCASE: Showcase = {
  bannerTitle: 'Bienvenue dans la Boutique',
  bannerText: 'Avatars, styles, compétences de Raphaël et protection pour toi et tes proches.',
  items: [],
  tileImages: {}
};

/** Affiches proposées tant que le Fondateur n'a pas créé les siennes (les éléments importants ; l'affiche Sentinelle ne s'affiche qu'aux Sentinelles). */
export const DEFAULT_POSTERS: ShowcaseItem[] = [
  { id: 'poster_avatars', title: 'Ton look, ton identité', subtitle: 'Avatars 3D, cadres et auras pour te démarquer.', tag: '🔥 Tendance', imageUrl: '', target: 'avatars' },
  { id: 'poster_raphael', title: 'Raphaël devient plus fort', subtitle: 'Débloque de nouvelles compétences pour ton assistant.', tag: '✨ Nouveau', imageUrl: '', target: 'raphael' },
  { id: 'poster_watcher', title: 'Un numéro d\'exception', subtitle: 'Choisis un numéro de Veilleur rare pour ton pseudo.', tag: '💎 Rare', imageUrl: '', target: 'watcher' },
  { id: 'poster_tokens', title: 'Recharge tes jetons', subtitle: 'Des packs pour tout débloquer.', tag: '🎁 À ne pas manquer', imageUrl: '', target: 'tokens' },
  { id: 'poster_wheel', title: 'Tente ta chance', subtitle: 'Un tour de roue par jour : jetons et articles à gagner.', tag: '🎡 À tenter', imageUrl: '', target: 'wheel' },
  { id: 'poster_sentinel_number', title: 'Ton numéro de Sentinelle', subtitle: 'Choisis un numéro favori pour ton nom public.', tag: '🛡️ Sentinelles', imageUrl: '', target: 'sentinel_number' }
];

const TARGET_IDS = new Set<string>(SHOWCASE_TARGETS.map((t) => t.id));
const clip = (v: unknown, n: number) => String(v ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n);

/** Couleur acceptée seulement au format #RRGGBB. */
export function safeColor(v: unknown): string {
  const s = String(v ?? '').trim();
  return /^#[0-9a-fA-F]{6}$/.test(s) ? s.toUpperCase() : '';
}

/** Image acceptée seulement en https (jamais de data:, javascript: ou http). */
export function safeImageUrl(v: unknown): string {
  const s = String(v ?? '').trim();
  if (!s || s.length > 600) return '';
  try {
    const u = new URL(s);
    return u.protocol === 'https:' ? u.toString() : '';
  } catch { return ''; }
}

export function sanitizeTileImages(raw: unknown): Partial<Record<ShowcaseTarget, string>> {
  const r: any = raw && typeof raw === 'object' ? raw : {};
  const out: Partial<Record<ShowcaseTarget, string>> = {};
  for (const t of SHOWCASE_TARGETS) { const u = safeImageUrl(r[t.id]); if (u) out[t.id] = u; }
  return out;
}

/** Nettoie ce qui vient de la base (ou du formulaire) : jamais de plantage, jamais de contenu dangereux. */
export function sanitizeShowcase(raw: unknown): Showcase {
  const r: any = raw && typeof raw === 'object' ? raw : {};
  const items: ShowcaseItem[] = (Array.isArray(r.items) ? r.items : [])
    .map((it: any, i: number): ShowcaseItem | null => {
      const title = clip(it?.title, 40);
      if (!title || !TARGET_IDS.has(String(it?.target))) return null;
      return { id: clip(it?.id, 40) || `it${i}`, title, subtitle: clip(it?.subtitle, 90), tag: clip(it?.tag, 16), imageUrl: safeImageUrl(it?.imageUrl), target: it.target as ShowcaseTarget, ...(safeColor(it?.textColor) ? { textColor: safeColor(it?.textColor) } : {}) };
    })
    .filter(Boolean)
    .slice(0, MAX_SHOWCASE_ITEMS) as ShowcaseItem[];
  return {
    bannerTitle: clip(r.bannerTitle, 60) || DEFAULT_SHOWCASE.bannerTitle,
    bannerText: clip(r.bannerText, 140) || DEFAULT_SHOWCASE.bannerText,
    items,
    tileImages: sanitizeTileImages(r.tileImages)
  };
}

/** Un article tendance n'est montré que si sa destination est réellement ouverte pour la personne. */
export function visibleItems(items: ShowcaseItem[], available: Set<string>): ShowcaseItem[] {
  return items.filter((i) => available.has(i.target));
}
