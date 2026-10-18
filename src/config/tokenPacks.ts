export interface TokenPackConfig {
  id: string;
  tokens: number;
  priceXof: number;
  originalPriceXof?: number | null;
  originalTokens?: number | null;
  label: string;
  badge?: string;
  popular?: boolean;
  isNew?: boolean;
  isSpecialOffer?: boolean;
  specialOfferLabel?: string | null;
  offerEndsAt?: string | null;
  active?: boolean;
  sortOrder?: number;
}

export interface TokenSatchelConfigDoc {
  packs: TokenPackConfig[];
  globalPromoActive?: boolean;
  globalPromoBanner?: string;
  updatedAt?: string;
  updatedBy?: string;
}

export const DEFAULT_TOKEN_PACKS: TokenPackConfig[] = [
  {
    id: 'pack_100',
    tokens: 100,
    priceXof: 500,
    originalPriceXof: null,
    label: 'Sacoche Citoyenne',
    badge: 'Découverte',
    popular: false,
    isNew: false,
    isSpecialOffer: false,
    specialOfferLabel: '',
    active: true,
    sortOrder: 1
  },
  {
    id: 'pack_300',
    tokens: 300,
    priceXof: 1200,
    originalPriceXof: null,
    label: 'Sacoche Avancée',
    badge: '-20%',
    popular: true,
    isNew: false,
    isSpecialOffer: false,
    specialOfferLabel: '',
    active: true,
    sortOrder: 2
  },
  {
    id: 'pack_750',
    tokens: 750,
    priceXof: 2500,
    originalPriceXof: null,
    label: 'Sacoche Épique',
    badge: '-33%',
    popular: false,
    isNew: false,
    isSpecialOffer: false,
    specialOfferLabel: '',
    active: true,
    sortOrder: 3
  },
  {
    id: 'pack_2000',
    tokens: 2000,
    priceXof: 5000,
    originalPriceXof: null,
    label: 'Coffre Souverain',
    badge: '-50% Super Prix',
    popular: false,
    isNew: false,
    isSpecialOffer: false,
    specialOfferLabel: '',
    active: true,
    sortOrder: 4
  }
];
