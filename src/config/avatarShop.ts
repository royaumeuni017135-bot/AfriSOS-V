export type AvatarStyle = '3D' | 'FLAT_2D' | 'PIXEL' | 'CARTOON' | 'ROBOT' | 'MINIMAL' | 'EMBLEM';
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
  { id: 'EMBLEM', label: 'Emblèmes', kind: 'style', emoji: '🛡️', sortOrder: 4, active: true },
  { id: '3D', label: 'Style 3D', kind: 'style', emoji: '🧊', sortOrder: 5, active: true },
  { id: 'FLAT_2D', label: 'Style 2D', kind: 'style', emoji: '🎨', sortOrder: 6, active: true },
];

export const toSvgDataUri = (svgString: string): string => 
  `data:image/svg+xml;utf8,${svgString.replace(/#/g, '%23').trim()}`;

const genFrameSvg = (content: string) => `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" fill="none">${content}</svg>`;

export const LION_EMBLEM_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100">
  <defs>
    <radialGradient id="ebonyLion" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#1F1A14"/>
      <stop offset="70%" stop-color="#120F0C"/>
      <stop offset="100%" stop-color="#080605"/>
    </radialGradient>
    <linearGradient id="goldLion" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FFF3B0"/>
      <stop offset="30%" stop-color="#D4AF37"/>
      <stop offset="70%" stop-color="#996515"/>
      <stop offset="100%" stop-color="#543D0C"/>
    </linearGradient>
    <linearGradient id="innerGoldLion" x1="0%" y1="100%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#AA7A1E"/>
      <stop offset="50%" stop-color="#F3E5AB"/>
      <stop offset="100%" stop-color="#8C5E0D"/>
    </linearGradient>
    <linearGradient id="sheenLion" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.35"/>
      <stop offset="40%" stop-color="#FFFFFF" stop-opacity="0.05"/>
      <stop offset="60%" stop-color="#000000" stop-opacity="0"/>
      <stop offset="100%" stop-color="#000000" stop-opacity="0.3"/>
    </linearGradient>
  </defs>
  <style>
    @keyframes goldShimmerLion {
      0%, 100% { opacity: 0.2; transform: scale(1); }
      50% { opacity: 0.5; transform: scale(1.02); }
    }
    .legendary-halo {
      transform-origin: 50px 50px;
      animation: goldShimmerLion 3.5s ease-in-out infinite;
    }
    @media (prefers-reduced-motion: reduce) {
      .legendary-halo { animation: none; opacity: 0.25; }
    }
  </style>
  <circle cx="50" cy="50" r="48" fill="url(#goldLion)"/>
  <circle cx="50" cy="50" r="46" fill="none" stroke="#2B1E09" stroke-width="1.2" stroke-dasharray="1.2 2.8" stroke-linecap="round"/>
  <circle cx="50" cy="50" r="44.2" fill="none" stroke="url(#innerGoldLion)" stroke-width="0.8"/>
  <circle cx="50" cy="50" r="43.5" fill="url(#ebonyLion)"/>
  <circle class="legendary-halo" cx="50" cy="50" r="41" fill="none" stroke="#FFE680" stroke-width="1" stroke-dasharray="3 6"/>
  <polygon points="50,14 43,24 57,24" fill="#FFE899"/>
  <polygon points="43,24 35,21 40,30" fill="#D4AF37"/>
  <polygon points="57,24 65,21 60,30" fill="#B3861B"/>
  <polygon points="35,21 27,27 34,34" fill="#996D14"/>
  <polygon points="65,21 73,27 66,34" fill="#7A530B"/>
  <polygon points="27,27 21,36 30,41" fill="#D4AF37"/>
  <polygon points="21,36 18,47 28,48" fill="#B3861B"/>
  <polygon points="18,47 19,58 29,55" fill="#8C6212"/>
  <polygon points="19,58 23,68 32,62" fill="#5E4007"/>
  <polygon points="23,68 31,76 37,68" fill="#422D05"/>
  <polygon points="73,27 79,36 70,41" fill="#FFE082"/>
  <polygon points="79,36 82,47 72,48" fill="#D4AF37"/>
  <polygon points="82,47 81,58 71,55" fill="#AA7A18"/>
  <polygon points="81,58 77,68 68,62" fill="#75500A"/>
  <polygon points="77,68 69,76 63,68" fill="#4A3205"/>
  <polygon points="37,68 44,80 50,72" fill="#8C6212"/>
  <polygon points="63,68 56,80 50,72" fill="#B3861B"/>
  <polygon points="44,80 50,86 56,80" fill="#D4AF37"/>
  <polygon points="50,42 36,46 38,62 50,68" fill="#2E2316"/>
  <polygon points="50,42 64,46 62,62 50,68" fill="#221A10"/>
  <polygon points="50,26 41,34 50,42" fill="#FFE58F"/>
  <polygon points="50,26 59,34 50,42" fill="#D4AF37"/>
  <polygon points="41,34 34,44 43,44" fill="#B88A1E"/>
  <polygon points="59,34 66,44 57,44" fill="#946C11"/>
  <polygon points="38,28 32,34 40,36" fill="#FFF3B0"/>
  <polygon points="38,28 40,36 43,32" fill="#996D14"/>
  <polygon points="62,28 68,34 60,36" fill="#FFE58F"/>
  <polygon points="62,28 60,36 57,32" fill="#7A530B"/>
  <polygon points="50,42 45,55 50,57" fill="#E8C86A"/>
  <polygon points="50,42 55,55 50,57" fill="#B88A1E"/>
  <polygon points="46,55 54,55 50,60" fill="#7A1C16"/>
  <polygon points="40,43 45,46 41,47" fill="#FFB703"/>
  <polygon points="60,43 55,46 59,47" fill="#FFB703"/>
  <circle cx="43" cy="45" r="0.8" fill="#FFF"/>
  <circle cx="57" cy="45" r="0.8" fill="#FFF"/>
  <polygon points="46,60 38,64 45,66 50,62" fill="#FDFBF7"/>
  <polygon points="54,60 62,64 55,66 50,62" fill="#E8DFD1"/>
  <polygon points="50,62 47,69 50,71 53,69" fill="#D4AF37"/>
  <path d="M12,24 Q50,-10 88,24 L78,34 Q50,6 22,34 Z" fill="url(#sheenLion)"/>
</svg>`;

export const ELEPHANT_EMBLEM_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100">
  <defs>
    <radialGradient id="ebonyElephant" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#1E1914"/>
      <stop offset="70%" stop-color="#110E0B"/>
      <stop offset="100%" stop-color="#060504"/>
    </radialGradient>
    <linearGradient id="goldElephant" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FFF3B0"/>
      <stop offset="35%" stop-color="#D4AF37"/>
      <stop offset="75%" stop-color="#996515"/>
      <stop offset="100%" stop-color="#4F3608"/>
    </linearGradient>
    <linearGradient id="sapphireGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#3A86C8"/>
      <stop offset="100%" stop-color="#14365D"/>
    </linearGradient>
    <linearGradient id="ivoryGrad" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#FFFFFF"/>
      <stop offset="70%" stop-color="#F2EDE2"/>
      <stop offset="100%" stop-color="#D9CFBC"/>
    </linearGradient>
    <linearGradient id="sheenElephant" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.32"/>
      <stop offset="35%" stop-color="#FFFFFF" stop-opacity="0.04"/>
      <stop offset="100%" stop-color="#000000" stop-opacity="0.25"/>
    </linearGradient>
  </defs>
  <circle cx="50" cy="50" r="48" fill="url(#goldElephant)"/>
  <circle cx="50" cy="50" r="46" fill="none" stroke="#2B1E09" stroke-width="1.3" stroke-dasharray="1.5 2.5"/>
  <circle cx="50" cy="50" r="44.2" fill="none" stroke="#D4AF37" stroke-width="0.8"/>
  <circle cx="50" cy="50" r="43.5" fill="url(#ebonyElephant)"/>
  <polygon points="40,32 18,22 13,38 22,58 35,54" fill="#2B2117"/>
  <polygon points="40,32 18,22 25,36" fill="#D4AF37"/>
  <polygon points="18,22 13,38 23,38" fill="#AA7A1E"/>
  <polygon points="13,38 22,58 28,48" fill="#5A3E0C"/>
  <polygon points="23,38 28,48 35,54" fill="#3D2908"/>
  <polygon points="20,32 25,27 28,34 23,39" fill="url(#sapphireGrad)"/>
  <polygon points="60,32 82,22 87,38 78,58 65,54" fill="#221A12"/>
  <polygon points="60,32 82,22 75,36" fill="#FFE58F"/>
  <polygon points="82,22 87,38 77,38" fill="#D4AF37"/>
  <polygon points="87,38 78,58 72,48" fill="#8C6212"/>
  <polygon points="77,38 72,48 65,54" fill="#4A3106"/>
  <polygon points="80,32 75,27 72,34 77,39" fill="url(#sapphireGrad)"/>
  <polygon points="50,18 40,26 50,34" fill="#FFE58F"/>
  <polygon points="50,18 60,26 50,34" fill="#D4AF37"/>
  <polygon points="40,26 34,36 43,42 50,34" fill="#AA7A1E"/>
  <polygon points="60,26 66,36 57,42 50,34" fill="#7D550C"/>
  <polygon points="50,24 53,28 50,32 47,28" fill="url(#sapphireGrad)" stroke="#FFE58F" stroke-width="0.5"/>
  <polygon points="36,36 42,40 37,42" fill="#E9C46A"/>
  <polygon points="64,36 58,40 63,42" fill="#E9C46A"/>
  <circle cx="39.5" cy="39" r="0.7" fill="#000"/>
  <circle cx="60.5" cy="39" r="0.7" fill="#000"/>
  <path d="M38,54 C30,62 26,72 32,80 C34,74 38,64 42,57 Z" fill="url(#ivoryGrad)" stroke="#AA8232" stroke-width="0.5"/>
  <path d="M62,54 C70,62 74,72 68,80 C66,74 62,64 58,57 Z" fill="url(#ivoryGrad)" stroke="#AA8232" stroke-width="0.5"/>
  <polygon points="43,42 57,42 55,50 45,50" fill="#D4AF37"/>
  <polygon points="45,50 55,50 54,58 46,58" fill="#AA7A1E"/>
  <polygon points="46,58 54,58 53,66 47,66" fill="#7D550C"/>
  <polygon points="47,66 53,66 52,74 48,74" fill="#5A3D08"/>
  <polygon points="48,74 52,74 50,82" fill="#3D2905"/>
  <line x1="45" y1="50" x2="55" y2="50" stroke="#FFF3B0" stroke-width="0.8"/>
  <line x1="46" y1="58" x2="54" y2="58" stroke="#FFF3B0" stroke-width="0.8"/>
  <line x1="47" y1="66" x2="53" y2="66" stroke="#FFF3B0" stroke-width="0.8"/>
  <line x1="48" y1="74" x2="52" y2="74" stroke="#FFF3B0" stroke-width="0.8"/>
  <path d="M12,24 Q50,-10 88,24 L78,34 Q50,6 22,34 Z" fill="url(#sheenElephant)"/>
</svg>`;

export const LEOPARD_EMBLEM_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100">
  <defs>
    <radialGradient id="ebonyLeopard" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#211A13"/>
      <stop offset="70%" stop-color="#120E0A"/>
      <stop offset="100%" stop-color="#060504"/>
    </radialGradient>
    <linearGradient id="goldLeopard" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FFF3B0"/>
      <stop offset="35%" stop-color="#D4AF37"/>
      <stop offset="75%" stop-color="#996515"/>
      <stop offset="100%" stop-color="#4F3608"/>
    </linearGradient>
    <linearGradient id="amberGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#F4A261"/>
      <stop offset="100%" stop-color="#E76F51"/>
    </linearGradient>
    <linearGradient id="emeraldGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#52B788"/>
      <stop offset="100%" stop-color="#1B4332"/>
    </linearGradient>
    <linearGradient id="sheenLeopard" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.32"/>
      <stop offset="35%" stop-color="#FFFFFF" stop-opacity="0.04"/>
      <stop offset="100%" stop-color="#000000" stop-opacity="0.25"/>
    </linearGradient>
  </defs>
  <circle cx="50" cy="50" r="48" fill="url(#goldLeopard)"/>
  <circle cx="50" cy="50" r="46" fill="none" stroke="#2B1E09" stroke-width="1.2" stroke-dasharray="2 2"/>
  <circle cx="50" cy="50" r="44.2" fill="none" stroke="#F4A261" stroke-width="0.8"/>
  <circle cx="50" cy="50" r="43.5" fill="url(#ebonyLeopard)"/>
  <polygon points="26,18 38,28 26,34" fill="#D4AF37"/>
  <polygon points="28,21 35,27 28,31" fill="#1C140D"/>
  <polygon points="30,23 34,27 30,29" fill="url(#amberGrad)"/>
  <polygon points="74,18 62,28 74,34" fill="#FFE58F"/>
  <polygon points="72,21 65,27 72,31" fill="#120D08"/>
  <polygon points="70,23 66,27 70,29" fill="url(#amberGrad)"/>
  <polygon points="50,22 38,28 50,38" fill="#FFE58F"/>
  <polygon points="50,22 62,28 50,38" fill="#D4AF37"/>
  <polygon points="38,28 28,38 40,42 50,38" fill="#B3861B"/>
  <polygon points="62,28 72,38 60,42 50,38" fill="#8C6212"/>
  <polygon points="28,38 24,52 36,54 40,42" fill="#D4AF37"/>
  <polygon points="72,38 76,52 64,54 60,42" fill="#AA7A18"/>
  <polygon points="24,52 30,68 40,64 36,54" fill="#75500A"/>
  <polygon points="76,52 70,68 60,64 64,54" fill="#4F3506"/>
  <polygon points="50,26 53,30 50,34 47,30" fill="url(#amberGrad)" stroke="#FFE58F" stroke-width="0.5"/>
  <polygon points="32,44 35,47 32,50 29,47" fill="url(#amberGrad)"/>
  <polygon points="30,55 33,58 30,61 27,58" fill="url(#amberGrad)"/>
  <polygon points="68,44 71,47 68,50 65,47" fill="url(#amberGrad)"/>
  <polygon points="70,55 73,58 70,61 67,58" fill="url(#amberGrad)"/>
  <polygon points="38,40 46,43 40,46" fill="url(#emeraldGrad)"/>
  <polygon points="62,40 54,43 60,46" fill="url(#emeraldGrad)"/>
  <polygon points="41,41 43,43 41,44" fill="#52B788"/>
  <polygon points="59,41 57,43 59,44" fill="#52B788"/>
  <circle cx="42" cy="43" r="0.8" fill="#FFF"/>
  <circle cx="58" cy="43" r="0.8" fill="#FFF"/>
  <polygon points="50,38 46,54 50,56" fill="#F4A261"/>
  <polygon points="50,38 54,54 50,56" fill="#D4AF37"/>
  <polygon points="47,54 53,54 50,58" fill="#E76F51"/>
  <polygon points="46,58 38,62 44,66 50,61" fill="#FDFBF7"/>
  <polygon points="54,58 62,62 56,66 50,61" fill="#E8DFD1"/>
  <polygon points="44,66 56,66 50,74" fill="#FFE58F"/>
  <polygon points="47,74 53,74 50,78" fill="#D4AF37"/>
  <path d="M12,24 Q50,-10 88,24 L78,34 Q50,6 22,34 Z" fill="url(#sheenLeopard)"/>
</svg>`;

export const INITIAL_AVATAR_CATALOG: AvatarShopItem[] = [
  // --- COLLECTION TOTEMS & PRESTIGE D'AFRIQUE (3 AVATARS TEST - DRAFT) ---
  {
    id: 'avatar-emblem-lion',
    name: 'Lion — Roi Majestueux',
    category: 'emblem',
    type: 'AVATAR',
    rarity: 'LEGENDAIRE',
    style: 'EMBLEM',
    theme: "Totems & Prestige d'Afrique",
    tier: 'PREMIUM',
    previewUrl: toSvgDataUri(LION_EMBLEM_SVG),
    priceTokens: 50,
    status: 'DRAFT',
    badge: 'NOUVEAU',
    license: 'ORIGINAL',
    sortOrder: 10,
    description: "Emblème royal du Lion d'Afrique en médaillon d'or ciselé, ivoire et ambre impérial.",
    createdAt: new Date().toISOString()
  },
  {
    id: 'avatar-emblem-elephant',
    name: 'Éléphant — Gardien Sacré',
    category: 'emblem',
    type: 'AVATAR',
    rarity: 'EPIQUE',
    style: 'EMBLEM',
    theme: "Totems & Prestige d'Afrique",
    tier: 'PREMIUM',
    previewUrl: toSvgDataUri(ELEPHANT_EMBLEM_SVG),
    priceTokens: 20,
    status: 'DRAFT',
    badge: 'NOUVEAU',
    license: 'ORIGINAL',
    sortOrder: 11,
    description: "Emblème noble de l'Éléphant d'Afrique, défenses d'ivoire sculpté et géométrie d'or et saphir.",
    createdAt: new Date().toISOString()
  },
  {
    id: 'avatar-emblem-leopard',
    name: 'Léopard — Œil de Braise',
    category: 'emblem',
    type: 'AVATAR',
    rarity: 'EPIQUE',
    style: 'EMBLEM',
    theme: "Totems & Prestige d'Afrique",
    tier: 'PREMIUM',
    previewUrl: toSvgDataUri(LEOPARD_EMBLEM_SVG),
    priceTokens: 20,
    status: 'DRAFT',
    badge: 'NOUVEAU',
    license: 'ORIGINAL',
    sortOrder: 12,
    description: "Emblème félin d'agilité et de prestance, rosettes d'ambre ardent, regard émeraude et or ébène.",
    createdAt: new Date().toISOString()
  },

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

  // --- AVATARS GRATUITS (CITOYEN & 3D) ---
  { id: '3d-kofi', name: 'Kofi 3D', category: '3d', type: 'AVATAR', rarity: 'COMMUN', style: '3D', theme: 'Citoyen', tier: 'FREE', previewUrl: 'https://api.dicebear.com/7.x/adventurer/svg?seed=Kofi&backgroundColor=b6e3f4', priceTokens: 0, status: 'ACTIVE', license: 'CC_BY_4', credit: 'DiceBear Adventurer', sortOrder: 1001 },
  { id: '3d-amina', name: 'Amina 3D', category: '3d', type: 'AVATAR', rarity: 'COMMUN', style: '3D', theme: 'Citoyen', tier: 'FREE', previewUrl: 'https://api.dicebear.com/7.x/adventurer/svg?seed=Amina&backgroundColor=b6e3f4', priceTokens: 0, status: 'ACTIVE', license: 'CC_BY_4', credit: 'DiceBear Adventurer', sortOrder: 1002 },
  { id: '3d-bakary', name: 'Bakary 3D', category: '3d', type: 'AVATAR', rarity: 'COMMUN', style: '3D', theme: 'Citoyen', tier: 'FREE', previewUrl: 'https://api.dicebear.com/7.x/adventurer/svg?seed=Bakary&backgroundColor=b6e3f4', priceTokens: 0, status: 'ACTIVE', license: 'CC_BY_4', credit: 'DiceBear Adventurer', sortOrder: 1003 },
  { id: '3d-fatou', name: 'Fatou 3D', category: '3d', type: 'AVATAR', rarity: 'COMMUN', style: '3D', theme: 'Citoyen', tier: 'FREE', previewUrl: 'https://api.dicebear.com/7.x/adventurer/svg?seed=Fatou&backgroundColor=b6e3f4', priceTokens: 0, status: 'ACTIVE', license: 'CC_BY_4', credit: 'DiceBear Adventurer', sortOrder: 1004 },
  { id: '3d-yao', name: 'Yao 3D', category: '3d', type: 'AVATAR', rarity: 'COMMUN', style: '3D', theme: 'Citoyen', tier: 'FREE', previewUrl: 'https://api.dicebear.com/7.x/adventurer/svg?seed=Yao&backgroundColor=b6e3f4', priceTokens: 0, status: 'ACTIVE', license: 'CC_BY_4', credit: 'DiceBear Adventurer', sortOrder: 1005 },
  { id: '3d-aya', name: 'Aya 3D', category: '3d', type: 'AVATAR', rarity: 'COMMUN', style: '3D', theme: 'Citoyen', tier: 'FREE', previewUrl: 'https://api.dicebear.com/7.x/adventurer/svg?seed=Aya&backgroundColor=b6e3f4', priceTokens: 0, status: 'ACTIVE', license: 'CC_BY_4', credit: 'DiceBear Adventurer', sortOrder: 1006 },
  { id: '3d-sekou', name: 'Sékou 3D', category: '3d', type: 'AVATAR', rarity: 'COMMUN', style: '3D', theme: 'Citoyen', tier: 'FREE', previewUrl: 'https://api.dicebear.com/7.x/adventurer/svg?seed=Sekou&backgroundColor=b6e3f4', priceTokens: 0, status: 'ACTIVE', license: 'CC_BY_4', credit: 'DiceBear Adventurer', sortOrder: 1007 },
  { id: '3d-mariam', name: 'Mariam 3D', category: '3d', type: 'AVATAR', rarity: 'COMMUN', style: '3D', theme: 'Citoyen', tier: 'FREE', previewUrl: 'https://api.dicebear.com/7.x/adventurer/svg?seed=Mariam&backgroundColor=b6e3f4', priceTokens: 0, status: 'ACTIVE', license: 'CC_BY_4', credit: 'DiceBear Adventurer', sortOrder: 1008 },
  { id: '3d-alpha-bot', name: 'Sentinelle Alpha', category: '3d', type: 'AVATAR', rarity: 'COMMUN', style: '3D', theme: 'Cyber', tier: 'FREE', previewUrl: 'https://api.dicebear.com/7.x/bottts/svg?seed=AlphaSentinel&backgroundColor=111827,0f172a,1e1b4b', priceTokens: 0, status: 'ACTIVE', license: 'CC_BY_4', credit: 'DiceBear Bottts', sortOrder: 1009 },
  { id: '3d-raphael-bot', name: 'Garde Raphaël', category: '3d', type: 'AVATAR', rarity: 'COMMUN', style: '3D', theme: 'Cyber', tier: 'FREE', previewUrl: 'https://api.dicebear.com/7.x/bottts/svg?seed=RaphaelGuardian&backgroundColor=111827,0f172a,1e1b4b', priceTokens: 0, status: 'ACTIVE', license: 'CC_BY_4', credit: 'DiceBear Bottts', sortOrder: 1010 },
  { id: '3d-shield-bot', name: 'Bouclier V1', category: '3d', type: 'AVATAR', rarity: 'COMMUN', style: '3D', theme: 'Cyber', tier: 'FREE', previewUrl: 'https://api.dicebear.com/7.x/bottts/svg?seed=ShieldProtector&backgroundColor=111827,0f172a,1e1b4b', priceTokens: 0, status: 'ACTIVE', license: 'CC_BY_4', credit: 'DiceBear Bottts', sortOrder: 1011 },
  { id: '3d-lorelei-ibrahim', name: 'Ibrahim 3D', category: '3d', type: 'AVATAR', rarity: 'COMMUN', style: '3D', theme: 'Citoyen', tier: 'FREE', previewUrl: 'https://api.dicebear.com/7.x/lorelei/svg?seed=Ibrahim&backgroundColor=ffd5dc', priceTokens: 0, status: 'ACTIVE', license: 'CC_BY_4', credit: 'DiceBear Lorelei', sortOrder: 1012 },
  { id: '3d-lorelei-salimata', name: 'Salimata 3D', category: '3d', type: 'AVATAR', rarity: 'COMMUN', style: '3D', theme: 'Citoyen', tier: 'FREE', previewUrl: 'https://api.dicebear.com/7.x/lorelei/svg?seed=Salimata&backgroundColor=ffd5dc', priceTokens: 0, status: 'ACTIVE', license: 'CC_BY_4', credit: 'DiceBear Lorelei', sortOrder: 1013 },
  { id: '3d-persona-mamadou', name: 'Mamadou 3D', category: '3d', type: 'AVATAR', rarity: 'COMMUN', style: '3D', theme: 'Citoyen', tier: 'FREE', previewUrl: 'https://api.dicebear.com/7.x/personas/svg?seed=Mamadou&backgroundColor=ffd5dc', priceTokens: 0, status: 'ACTIVE', license: 'CC_BY_4', credit: 'DiceBear Personas', sortOrder: 1014 },
];

export const DEFAULT_AVATAR_CATALOG = INITIAL_AVATAR_CATALOG;
