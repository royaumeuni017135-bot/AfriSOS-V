export type AvatarStyle = '3D' | 'FLAT_2D' | 'PIXEL' | 'CARTOON' | 'ROBOT' | 'MINIMAL';
export type AvatarType = 'AVATAR' | 'FRAME' | 'AURA' | 'ACCESSORY';
export type AvatarRarity = 'COMMUN' | 'RARE' | 'EPIQUE' | 'LEGENDAIRE';
export type AvatarTier = 'FREE' | 'PREMIUM';
export type AvatarLicense = 'CC0' | 'CC_BY_4' | 'ORIGINAL' | 'ARTIST_TERMS';

export interface AvatarShopItem {
  id: string;
  name: string;
  category: string; 
  type: AvatarType;
  rarity: AvatarRarity;
  style: AvatarStyle;
  theme: string;
  tier: AvatarTier;
  previewUrl: string;
  priceTokens: number;
  status: 'DRAFT' | 'ACTIVE' | 'FROZEN' | 'HIDDEN';
  badge?: 'NOUVEAU' | 'POPULAIRE' | null;
  license: AvatarLicense;
  credit?: string;
  sortOrder: number;
  description?: string;
  edition?: {
    maxQuantity?: number;
    soldCount: number;
    endsAt?: string;
  };
  createdAt?: string;
  updatedAt?: string;
}

export interface AvatarCategory {
  id: string;
  label: string;
  kind: 'style' | 'theme' | 'type';
  emoji: string;
  sortOrder: number;
  active: boolean;
}

export const INITIAL_AVATAR_CATEGORIES: AvatarCategory[] = [
  { id: 'all', label: 'Tous', kind: 'type', emoji: '✨', sortOrder: 0, active: true },
  { id: 'AVATAR', label: 'Profils', kind: 'type', emoji: '👤', sortOrder: 1, active: true },
  { id: 'FRAME', label: 'Cadres', kind: 'type', emoji: '🖼️', sortOrder: 2, active: true },
  { id: 'AURA', label: 'Auras', kind: 'type', emoji: '✨', sortOrder: 3, active: true },
  { id: '3D', label: 'Style 3D', kind: 'style', emoji: '🧊', sortOrder: 4, active: true },
  { id: 'FLAT_2D', label: 'Style 2D', kind: 'style', emoji: '🎨', sortOrder: 5, active: true },
];

const genFrameSvg = (content: string) => `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" fill="none">${content}</svg>`;

export const INITIAL_AVATAR_CATALOG: AvatarShopItem[] = [
  // --- AVATARS EXISTANTS (EXTRAIT) ---
  { id: 'avatar-sentinelle-or', name: 'Sentinelle Dorée', category: '3d', type: 'AVATAR', rarity: 'RARE', style: '3D', theme: 'Officiel', tier: 'PREMIUM', previewUrl: 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs><radialGradient id="g1" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="%23FFF3B0"/><stop offset="100%" stop-color="%23D4AF37"/></radialGradient></defs><circle cx="50" cy="50" r="48" fill="url(%23g1)" stroke="%23FFF" stroke-width="3"/><circle cx="38" cy="48" r="5" fill="%23000"/><circle cx="62" cy="48" r="5" fill="%23000"/><path d="M38 65 Q50 78 62 65" fill="none" stroke="%23000" stroke-width="4"/></svg>', priceTokens: 20, status: 'ACTIVE', badge: 'POPULAIRE', license: 'ORIGINAL', sortOrder: 1 },
  
  // --- COSMETIQUES : CADRES (FRAMES) ---
  { id: 'frame-royal-gold', name: 'Cadre Royal Doré', category: 'frames', type: 'FRAME', rarity: 'LEGENDAIRE', style: 'MINIMAL', theme: 'Cosmétique', tier: 'PREMIUM', previewUrl: genFrameSvg('<circle cx="50" cy="50" r="46" stroke="%23D4AF37" stroke-width="8" stroke-dasharray="10 5"/><circle cx="50" cy="50" r="49" stroke="%23FFF3B0" stroke-width="2"/>'), priceTokens: 100, status: 'ACTIVE', license: 'ORIGINAL', sortOrder: 100, edition: { maxQuantity: 50, soldCount: 0 } },
  { id: 'frame-pagne-modern', name: 'Cadre Motif Pagne', category: 'frames', type: 'FRAME', rarity: 'EPIQUE', style: 'FLAT_2D', theme: 'Cosmétique', tier: 'PREMIUM', previewUrl: genFrameSvg('<rect x="5" y="5" width="90" height="90" rx="45" stroke="%23E67E22" stroke-width="10"/><path d="M10 50 L90 50 M50 10 L50 90" stroke="%23F1C40F" stroke-width="2" stroke-dasharray="4 2"/>'), priceTokens: 50, status: 'ACTIVE', license: 'ORIGINAL', sortOrder: 101 },
  { id: 'frame-pearls', name: 'Cercle de Perles', category: 'frames', type: 'FRAME', rarity: 'RARE', style: 'MINIMAL', theme: 'Cosmétique', tier: 'PREMIUM', previewUrl: genFrameSvg('<circle cx="50" cy="50" r="44" stroke="%23E8DFD1" stroke-width="6" stroke-dasharray="0.1 8" stroke-linecap="round"/>'), priceTokens: 30, status: 'ACTIVE', license: 'ORIGINAL', sortOrder: 102 },
  { id: 'frame-simple-ebony', name: 'Cadre Ébène Pur', category: 'frames', type: 'FRAME', rarity: 'COMMUN', style: 'MINIMAL', theme: 'Cosmétique', tier: 'PREMIUM', previewUrl: genFrameSvg('<circle cx="50" cy="50" r="47" stroke="%233D2A1D" stroke-width="6"/>'), priceTokens: 10, status: 'ACTIVE', license: 'ORIGINAL', sortOrder: 103 },
  { id: 'frame-ivory-aura', name: 'Cadre Aura Ivoire', category: 'frames', type: 'FRAME', rarity: 'RARE', style: 'MINIMAL', theme: 'Cosmétique', tier: 'PREMIUM', previewUrl: genFrameSvg('<circle cx="50" cy="50" r="48" stroke="%23FDFBF7" stroke-width="4" opacity="0.8"/><circle cx="50" cy="50" r="45" stroke="%23E8DFD1" stroke-width="1"/>'), priceTokens: 25, status: 'ACTIVE', license: 'ORIGINAL', sortOrder: 104 },
  { id: 'frame-ebony-gold', name: 'Cadre Ébène & Or', category: 'frames', type: 'FRAME', rarity: 'EPIQUE', style: 'MINIMAL', theme: 'Cosmétique', tier: 'PREMIUM', previewUrl: genFrameSvg('<circle cx="50" cy="50" r="47" stroke="%231A1A1A" stroke-width="6"/><path d="M20 20 L30 30 M80 20 L70 30 M20 80 L30 70 M80 80 L70 70" stroke="%23D4AF37" stroke-width="4" stroke-linecap="round"/>'), priceTokens: 60, status: 'ACTIVE', license: 'ORIGINAL', sortOrder: 105 },

  // --- COSMETIQUES : AURAS ---
  { id: 'aura-golden-breath', name: 'Souffle Doré', category: 'auras', type: 'AURA', rarity: 'LEGENDAIRE', style: 'MINIMAL', theme: 'Cosmétique', tier: 'PREMIUM', previewUrl: genFrameSvg('<circle cx="50" cy="50" r="40" fill="url(%23grad-gold)" opacity="0.6"><animate attributeName="r" values="35;45;35" dur="3s" repeatCount="indefinite"/><animate attributeName="opacity" values="0.2;0.6;0.2" dur="3s" repeatCount="indefinite"/></circle><defs><radialGradient id="grad-gold"><stop offset="0%" stop-color="%23D4AF37" stop-opacity="0"/><stop offset="100%" stop-color="%23D4AF37"/></radialGradient></defs>'), priceTokens: 80, status: 'ACTIVE', license: 'ORIGINAL', sortOrder: 200 },
  { id: 'aura-fire-embers', name: 'Braises Ardentes', category: 'auras', type: 'AURA', rarity: 'EPIQUE', style: '3D', theme: 'Cosmétique', tier: 'PREMIUM', previewUrl: genFrameSvg('<circle cx="50" cy="50" r="42" stroke="%23FF4500" stroke-width="4" stroke-dasharray="2 10"><animateTransform attributeName="transform" type="rotate" from="0 50 50" to="360 50 50" dur="10s" repeatCount="indefinite"/></circle>'), priceTokens: 45, status: 'ACTIVE', license: 'ORIGINAL', sortOrder: 201 },
  { id: 'aura-night-glow', name: 'Éclat Nocturne', category: 'auras', type: 'AURA', rarity: 'RARE', style: 'MINIMAL', theme: 'Cosmétique', tier: 'PREMIUM', previewUrl: genFrameSvg('<circle cx="50" cy="50" r="45" stroke="%2300008B" stroke-width="10" opacity="0.3"/><circle cx="50" cy="50" r="45" stroke="%2300BFFF" stroke-width="2" stroke-dasharray="1 15" stroke-linecap="round"><animateTransform attributeName="transform" type="rotate" from="360 50 50" to="0 50 50" dur="5s" repeatCount="indefinite"/></circle>'), priceTokens: 25, status: 'ACTIVE', license: 'ORIGINAL', sortOrder: 202 },
  { id: 'aura-solar-halo', name: 'Halo Solaire', category: 'auras', type: 'AURA', rarity: 'EPIQUE', style: 'MINIMAL', theme: 'Cosmétique', tier: 'PREMIUM', previewUrl: genFrameSvg('<circle cx="50" cy="50" r="43" stroke="%23F1C40F" stroke-width="2" stroke-dasharray="4 4" opacity="0.6"><animate attributeName="stroke-width" values="1;4;1" dur="2s" repeatCount="indefinite"/></circle>'), priceTokens: 40, status: 'ACTIVE', license: 'ORIGINAL', sortOrder: 203 },
  { id: 'aura-ancestral-prot', name: 'Ancestrale', category: 'auras', type: 'AURA', rarity: 'LEGENDAIRE', style: 'FLAT_2D', theme: 'Cosmétique', tier: 'PREMIUM', previewUrl: genFrameSvg('<path d="M10 50 Q50 10 90 50 Q50 90 10 50" stroke="%23D4AF37" stroke-width="2" fill="none" opacity="0.4"><animate attributeName="opacity" values="0.1;0.5;0.1" dur="4s" repeatCount="indefinite"/></path><circle cx="50" cy="50" r="48" stroke="%23D4AF37" stroke-width="1" stroke-dasharray="2 2"/>'), priceTokens: 95, status: 'ACTIVE', license: 'ORIGINAL', sortOrder: 204, edition: { maxQuantity: 20, soldCount: 0 } },
  { id: 'aura-blue-vibe', name: 'Vibration Bleue', category: 'auras', type: 'AURA', rarity: 'COMMUN', style: 'MINIMAL', theme: 'Cosmétique', tier: 'PREMIUM', previewUrl: genFrameSvg('<circle cx="50" cy="50" r="42" stroke="%233498DB" stroke-width="2" opacity="0.3"/>'), priceTokens: 5, status: 'ACTIVE', license: 'ORIGINAL', sortOrder: 205 },
  
  // --- COSMETIQUES : ACCESSOIRES ---
  { id: 'acc-cool-shades', name: 'Lunettes Stylées', category: 'acc', type: 'ACCESSORY', rarity: 'RARE', style: 'FLAT_2D', theme: 'Style', tier: 'PREMIUM', previewUrl: genFrameSvg('<path d="M25 45 Q35 45 45 45 M55 45 Q65 45 75 45" stroke="black" stroke-width="6" stroke-linecap="round"/><path d="M25 45 L20 40 M75 45 L80 40" stroke="black" stroke-width="2"/>'), priceTokens: 15, status: 'ACTIVE', license: 'ORIGINAL', sortOrder: 300 },
  { id: 'acc-crown-small', name: 'Petite Couronne', category: 'acc', type: 'ACCESSORY', rarity: 'EPIQUE', style: 'MINIMAL', theme: 'Royal', tier: 'PREMIUM', previewUrl: genFrameSvg('<path d="M30 40 L35 30 L50 40 L65 30 L70 40 Z" fill="%23D4AF37" stroke="%23B5952F" stroke-width="2"/>'), priceTokens: 40, status: 'ACTIVE', license: 'ORIGINAL', sortOrder: 301 },
  { id: 'acc-detective-hat', name: 'Chapeau Détective', category: 'acc', type: 'ACCESSORY', rarity: 'RARE', style: 'MINIMAL', theme: 'Mystère', tier: 'PREMIUM', previewUrl: genFrameSvg('<path d="M20 40 L80 40 M30 40 L30 25 Q50 20 70 25 L70 40" stroke="%233D2A1D" stroke-width="4" fill="%233D2A1D"/>'), priceTokens: 25, status: 'ACTIVE', license: 'ORIGINAL', sortOrder: 302 },

  // --- REPLI / GRATUITS ---
  { id: '3d-kofi', name: 'Kofi 3D', category: '3d', type: 'AVATAR', rarity: 'COMMUN', style: '3D', theme: 'Citoyen', tier: 'FREE', previewUrl: 'https://api.dicebear.com/7.x/adventurer/svg?seed=Kofi&backgroundColor=b6e3f4', priceTokens: 0, status: 'ACTIVE', license: 'CC_BY_4', credit: 'DiceBear Adventurer', sortOrder: 1001 },
];

export const DEFAULT_AVATAR_CATALOG = INITIAL_AVATAR_CATALOG;
