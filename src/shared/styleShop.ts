/**
 * Boutique de style : cosmétiques achetés en jetons (couleurs de nom, bannières, titres, voix de Raphaël, ambiances).
 * Catalogue défini ici (sans image : tout est rendu en CSS / texte). Le Fondateur peut changer les prix et masquer des articles.
 */
export type StyleKind = 'nameColor' | 'banner' | 'title' | 'voice' | 'ambiance' | 'wallpaper';

export interface StyleItem {
  id: string;
  kind: StyleKind;
  name: string;
  price: number;
  /** nameColor : couleur CSS ; banner : dégradé CSS ; title : texte affiché ; ambiance : couleur de bordure */
  value?: string;
  /** voice : vitesse et tonalité */
  rate?: number;
  pitch?: number;
  /** ambiance : décor affiché dans le coin de la carte profil */
  emoji?: string;
}

export const STYLE_KINDS: Array<{ id: StyleKind; label: string; field: string }> = [
  { id: 'nameColor', label: 'Couleur du nom', field: 'styleNameColor' },
  { id: 'banner', label: 'Bannières', field: 'styleBanner' },
  { id: 'title', label: 'Titres', field: 'styleTitle' },
  { id: 'voice', label: 'Voix de Raphaël', field: 'styleVoice' },
  { id: 'ambiance', label: 'Ambiances', field: 'styleAmbiance' },
  { id: 'wallpaper', label: 'Fonds d\'écran', field: 'styleWallpaper' }
];

/** Catégories visibles par les citoyens : les fonds d'écran sont réservés au Fondateur. */
export const PUBLIC_STYLE_KINDS = STYLE_KINDS.filter((k) => k.id !== 'wallpaper');
export const FOUNDER_ONLY_KINDS: StyleKind[] = ['wallpaper'];

/** Voix de Raphaël : retirées de la vente (ce n'étaient que vitesse + tonalité, déjà gratuits). À remettre à true quand de vraies voix existeront. Les voix déjà achetées restent utilisables. */
export const VOICES_ON_SALE = false;

export const STYLE_CATALOG: StyleItem[] = [
  // Couleurs du nom
  { id: 'nc_or', kind: 'nameColor', name: 'Or royal', price: 40, value: '#D4AF37' },
  { id: 'nc_emeraude', kind: 'nameColor', name: 'Émeraude', price: 40, value: '#10B981' },
  { id: 'nc_saphir', kind: 'nameColor', name: 'Saphir', price: 50, value: '#3B82F6' },
  { id: 'nc_rubis', kind: 'nameColor', name: 'Rubis', price: 50, value: '#E11D48' },
  { id: 'nc_amethyste', kind: 'nameColor', name: 'Améthyste', price: 60, value: '#A855F7' },
  { id: 'nc_orange', kind: 'nameColor', name: 'Soleil d\'Abidjan', price: 60, value: '#F97316' },
  { id: 'nc_turquoise', kind: 'nameColor', name: 'Lagune', price: 70, value: '#06B6D4' },
  { id: 'nc_rose', kind: 'nameColor', name: 'Hibiscus', price: 80, value: '#EC4899' },
  // Bannières (bandeau en haut de la carte profil)
  { id: 'bn_savane', kind: 'banner', name: 'Savane', price: 80, value: 'linear-gradient(90deg,#B45309,#F59E0B)' },
  { id: 'bn_lagune', kind: 'banner', name: 'Lagune', price: 80, value: 'linear-gradient(90deg,#0E7490,#22D3EE)' },
  { id: 'bn_foret', kind: 'banner', name: 'Forêt', price: 100, value: 'linear-gradient(90deg,#065F46,#34D399)' },
  { id: 'bn_crepuscule', kind: 'banner', name: 'Crépuscule', price: 110, value: 'linear-gradient(90deg,#7C2D12,#DB2777,#7C3AED)' },
  { id: 'bn_nuit', kind: 'banner', name: 'Nuit étoilée', price: 120, value: 'linear-gradient(90deg,#0F172A,#1E3A8A,#4C1D95)' },
  { id: 'bn_or', kind: 'banner', name: 'Reflets dorés', price: 140, value: 'linear-gradient(90deg,#78350F,#D4AF37,#FDE68A,#D4AF37)' },
  { id: 'bn_drapeau', kind: 'banner', name: 'Couleurs d\'Éburnie', price: 160, value: 'linear-gradient(90deg,#F77F00 33%,#FFFFFF 33% 66%,#009E60 66%)' },
  // Titres (texte sous le nom)
  { id: 'ti_gardien', kind: 'title', name: 'Gardien du quartier', price: 60, value: 'Gardien du quartier' },
  { id: 'ti_vigie', kind: 'title', name: 'Vigie attentive', price: 60, value: 'Vigie attentive' },
  { id: 'ti_ambassadeur', kind: 'title', name: 'Ambassadeur', price: 80, value: 'Ambassadeur' },
  { id: 'ti_eclaireur', kind: 'title', name: 'Éclaireur', price: 80, value: 'Éclaireur' },
  { id: 'ti_sage', kind: 'title', name: 'Sage du village', price: 100, value: 'Sage du village' },
  { id: 'ti_veilleur', kind: 'title', name: 'Veilleur de nuit', price: 120, value: 'Veilleur de nuit' },
  { id: 'ti_bouclier', kind: 'title', name: 'Bouclier des proches', price: 140, value: 'Bouclier des proches' },
  { id: 'ti_lanterne', kind: 'title', name: 'Lanterne de la communauté', price: 160, value: 'Lanterne de la communauté' },
  // Voix de Raphaël
  { id: 'vo_pose', kind: 'voice', name: 'Posé', price: 100, rate: 0.85, pitch: 0.9 },
  { id: 'vo_dynamique', kind: 'voice', name: 'Dynamique', price: 100, rate: 1.2, pitch: 1.15 },
  { id: 'vo_grave', kind: 'voice', name: 'Grave', price: 140, rate: 0.95, pitch: 0.6 },
  { id: 'vo_clair', kind: 'voice', name: 'Clair', price: 140, rate: 1.05, pitch: 1.5 },
  { id: 'vo_radio', kind: 'voice', name: 'Voix radio', price: 180, rate: 1.1, pitch: 0.75 },
  { id: 'vo_conteur', kind: 'voice', name: 'Conteur', price: 200, rate: 0.9, pitch: 1.1 },
  { id: 'vo_douce', kind: 'voice', name: 'Douce', price: 120, rate: 0.9, pitch: 1.35 },
  { id: 'vo_alerte', kind: 'voice', name: 'Alerte', price: 120, rate: 1.5, pitch: 1.0 },
  // Ambiances (bordure et décor de la carte profil)
  { id: 'am_fin_annee', kind: 'ambiance', name: 'Fin d\'année', price: 240, value: '#DC2626', emoji: '🎄' },
  { id: 'am_etoiles', kind: 'ambiance', name: 'Nuit d\'étoiles', price: 200, value: '#6366F1', emoji: '✨' },
  { id: 'am_savane', kind: 'ambiance', name: 'Savane dorée', price: 200, value: '#F59E0B', emoji: '🌅' },
  { id: 'am_pluie', kind: 'ambiance', name: 'Saison des pluies', price: 240, value: '#0EA5E9', emoji: '🌧️' },
  { id: 'am_fete', kind: 'ambiance', name: 'Jour de fête', price: 300, value: '#EC4899', emoji: '🎉' },
  // Fonds d'écran animés (value = clé de la scène dans WALLPAPER_SCENES)
  { id: 'wp_halloween', kind: 'wallpaper', name: 'Nuit d\'Halloween', price: 400, value: 'halloween', emoji: '🎃' },
  { id: 'wp_stade', kind: 'wallpaper', name: 'Soir de match', price: 400, value: 'stade', emoji: '⚽' },
  { id: 'wp_etoiles', kind: 'wallpaper', name: 'Ciel étoilé', price: 300, value: 'etoiles', emoji: '✨' },
  { id: 'wp_pluie', kind: 'wallpaper', name: 'Saison des pluies', price: 300, value: 'pluie', emoji: '🌧️' },
  { id: 'wp_savane', kind: 'wallpaper', name: 'Savane au crépuscule', price: 360, value: 'savane', emoji: '🌅' },
  { id: 'wp_fete', kind: 'wallpaper', name: 'Pluie de confettis', price: 440, value: 'fete', emoji: '🎉' },
  { id: 'wp_neige', kind: 'wallpaper', name: 'Fin d\'année', price: 440, value: 'neige', emoji: '❄️' }
];

export interface WallpaperScene {
  /** Fond (dégradé CSS), sombre pour garder les textes lisibles */
  background: string;
  /** Éléments qui bougent doucement (emoji) */
  particles: string[];
  /** 'fall' : tombent ; 'rise' : montent ; 'drift' : flottent */
  motion: 'fall' | 'rise' | 'drift';
}

export const WALLPAPER_SCENES: Record<string, WallpaperScene> = {
  halloween: { background: 'radial-gradient(ellipse at 50% 0%,#5B21B6 0%,#2E1065 40%,#0B0614 100%)', particles: ['🎃', '🦇', '👻', '🕸️'], motion: 'drift' },
  stade: { background: 'repeating-linear-gradient(0deg,#14532D 0 48px,#166534 48px 96px)', particles: ['⚽', '🏆', '👏'], motion: 'rise' },
  etoiles: { background: 'radial-gradient(ellipse at 50% 100%,#312E81 0%,#1E1B4B 45%,#020617 100%)', particles: ['✨', '⭐', '🌙'], motion: 'drift' },
  pluie: { background: 'linear-gradient(180deg,#0C4A6E 0%,#1E293B 60%,#0F172A 100%)', particles: ['💧', '🌧️'], motion: 'fall' },
  savane: { background: 'linear-gradient(180deg,#7C2D12 0%,#C2410C 35%,#F59E0B 70%,#451A03 100%)', particles: ['🦋', '🌾', '🌅'], motion: 'drift' },
  fete: { background: 'linear-gradient(160deg,#831843 0%,#4C1D95 50%,#1E1B4B 100%)', particles: ['🎉', '🎊', '✨', '🎈'], motion: 'fall' },
  neige: { background: 'linear-gradient(180deg,#0F172A 0%,#1E3A8A 55%,#0F172A 100%)', particles: ['❄️', '🎄', '⭐'], motion: 'fall' }
};


export const getStyleItem = (id: string | null | undefined): StyleItem | undefined =>
  id ? STYLE_CATALOG.find((i) => i.id === id) : undefined;

export const styleFieldForKind = (kind: string): string | undefined =>
  STYLE_KINDS.find((k) => k.id === kind)?.field;
