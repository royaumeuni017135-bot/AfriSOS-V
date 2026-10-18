import fs from 'fs';
import { ALL_PREMIUM_AVATAR_ASSETS } from '../server/premiumAvatarAssets';

const previews = JSON.parse(fs.readFileSync('temp_previews.json', 'utf8'));
const existingCode = fs.readFileSync('src/config/avatarShop.ts', 'utf8');

const header = `export type AvatarStyle = '3D' | 'FLAT_2D' | 'PIXEL' | 'CARTOON' | 'ROBOT' | 'MINIMAL' | 'EMBLEM';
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
  'data:image/svg+xml;utf8,' + svgString.replace(/#/g, '%23').trim();

const genFrameSvg = (content: string) =>
  'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" fill="none">' + content + '</svg>';

// Previews dégradées des avatars premium (avec filigrane AFRISOS APERCU, sans détails fins)
export const DEGRADED_PREMIUM_PREVIEWS: Record<string, string> = ${JSON.stringify(previews, null, 2)};
`;

const totemItems = ALL_PREMIUM_AVATAR_ASSETS.map((asset, idx) => {
  return `  {
    id: '${asset.id}',
    name: '${asset.name}',
    category: 'emblem',
    type: 'AVATAR',
    rarity: '${asset.rarity}',
    style: 'EMBLEM',
    theme: "Totems & Prestige d'Afrique",
    tier: 'PREMIUM',
    previewUrl: DEGRADED_PREMIUM_PREVIEWS['${asset.id}'],
    priceTokens: ${asset.priceTokens},
    status: 'DRAFT',
    badge: 'NOUVEAU',
    license: 'ORIGINAL',
    sortOrder: ${10 + idx},
    description: ${JSON.stringify(asset.description)},
    createdAt: new Date().toISOString()
  }`;
}).join(',\n');

const existingStart = existingCode.indexOf('  // --- AVATARS EXISTANTS (EXTRAIT) ---');
const restOfCatalog = existingCode.substring(existingStart);

const fullFile = header + `\nexport const INITIAL_AVATAR_CATALOG: AvatarShopItem[] = [\n  // --- COLLECTION TOTEMS & PRESTIGE D'AFRIQUE (9 AVATARS PREMIUM - DRAFT) ---\n${totemItems},\n\n${restOfCatalog}`;

fs.writeFileSync('src/config/avatarShop.ts', fullFile);
console.log('src/config/avatarShop.ts successfully regenerated with 9 premium items!');
