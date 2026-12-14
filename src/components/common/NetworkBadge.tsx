import React from 'react';
import type { NetworkKind } from '../../services/contactConfigService';
import { safeNetworkIcon } from '../../services/contactConfigService';
import { Camera, Megaphone, Music, Phone, ThumbsUp, Users } from 'lucide-react';

export type { NetworkKind };

/**
 * Pastille de réseau reconnaissable sans lire : une couleur + un pictogramme propres à chaque réseau.
 * (Pictogrammes génériques : on n'utilise pas les logos officiels des marques.)
 */
const STYLES: Record<NetworkKind, { bg: string; Icon: React.ComponentType<{ className?: string }>; label: string }> = {
  'wa-contact': { bg: '#16A34A', Icon: Phone, label: 'Contact WhatsApp' },
  'wa-group': { bg: '#15803D', Icon: Users, label: 'Groupe WhatsApp' },
  'wa-channel': { bg: '#0F766E', Icon: Megaphone, label: 'Chaîne WhatsApp' },
  facebook: { bg: '#1D4ED8', Icon: ThumbsUp, label: 'Facebook' },
  instagram: { bg: 'linear-gradient(45deg,#F59E0B,#DB2777,#7C3AED)', Icon: Camera, label: 'Instagram' },
  tiktok: { bg: '#111111', Icon: Music, label: 'TikTok' }
};

export const NetworkBadge: React.FC<{ kind: NetworkKind; size?: number; iconUrl?: string }> = ({ kind, size = 36, iconUrl }) => {
  const { bg, Icon } = STYLES[kind];
  const custom = safeNetworkIcon(iconUrl);
  if (custom) {
    return (
      <img
        src={custom}
        alt=""
        aria-hidden="true"
        data-testid={`network-logo-${kind}`}
        className="shrink-0 rounded-xl object-contain bg-white"
        style={{ width: size, height: size }}
      />
    );
  }
  return (
    <span
      aria-hidden="true"
      data-testid={`network-badge-${kind}`}
      className="shrink-0 rounded-xl flex items-center justify-center"
      style={{ width: size, height: size, background: bg, boxShadow: kind === 'tiktok' ? 'inset 0 0 0 2px #25F4EE, inset 0 0 0 4px #FE2C55' : undefined }}
    >
      <Icon className="w-1/2 h-1/2 text-white" />
    </span>
  );
};
