/** Vitrine de la Boutique : bandeau et articles « tendance » que le Fondateur pilote depuis la Boutique elle-même. */
export const SHOWCASE_DOC = { collection: 'appSettings', id: 'boutiqueShowcase' } as const;

export type ShowcaseTarget = 'tokens' | 'avatars' | 'style' | 'raphael' | 'watcher' | 'pack' | 'offers' | 'manage';

export const SHOWCASE_TARGETS: Array<{ id: ShowcaseTarget; label: string }> = [
  { id: 'tokens', label: 'Acheter des jetons' },
  { id: 'avatars', label: 'Boutique Avatars' },
  { id: 'style', label: 'Boutique Style' },
  { id: 'raphael', label: 'Boutique Raphaël' },
  { id: 'watcher', label: 'Numéro de Veilleur' },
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
}

export interface Showcase {
  bannerTitle: string;
  bannerText: string;
  items: ShowcaseItem[];
}

export const MAX_SHOWCASE_ITEMS = 8;
export const DEFAULT_SHOWCASE: Showcase = {
  bannerTitle: 'Bienvenue dans la Boutique',
  bannerText: 'Avatars, styles, compétences de Raphaël et protection pour toi et tes proches.',
  items: []
};

const TARGET_IDS = new Set<string>(SHOWCASE_TARGETS.map((t) => t.id));
const clip = (v: unknown, n: number) => String(v ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n);

/** Image acceptée seulement en https (jamais de data:, javascript: ou http). */
export function safeImageUrl(v: unknown): string {
  const s = String(v ?? '').trim();
  if (!s || s.length > 600) return '';
  try {
    const u = new URL(s);
    return u.protocol === 'https:' ? u.toString() : '';
  } catch { return ''; }
}

/** Nettoie ce qui vient de la base (ou du formulaire) : jamais de plantage, jamais de contenu dangereux. */
export function sanitizeShowcase(raw: unknown): Showcase {
  const r: any = raw && typeof raw === 'object' ? raw : {};
  const items: ShowcaseItem[] = (Array.isArray(r.items) ? r.items : [])
    .map((it: any, i: number): ShowcaseItem | null => {
      const title = clip(it?.title, 40);
      if (!title || !TARGET_IDS.has(String(it?.target))) return null;
      return { id: clip(it?.id, 40) || `it${i}`, title, subtitle: clip(it?.subtitle, 90), tag: clip(it?.tag, 16), imageUrl: safeImageUrl(it?.imageUrl), target: it.target as ShowcaseTarget };
    })
    .filter(Boolean)
    .slice(0, MAX_SHOWCASE_ITEMS) as ShowcaseItem[];
  return {
    bannerTitle: clip(r.bannerTitle, 60) || DEFAULT_SHOWCASE.bannerTitle,
    bannerText: clip(r.bannerText, 140) || DEFAULT_SHOWCASE.bannerText,
    items
  };
}

/** Un article tendance n'est montré que si sa destination est réellement ouverte pour la personne. */
export function visibleItems(items: ShowcaseItem[], available: Set<string>): ShowcaseItem[] {
  return items.filter((i) => available.has(i.target));
}
