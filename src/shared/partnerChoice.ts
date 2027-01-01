/**
 * « Choisir mon prestataire » : option payante en jetons.
 * Par défaut, une demande part à tous les prestataires proches (le premier qui accepte la prend).
 * Avec l'option, le prestataire choisi est prioritaire pendant un délai ; le client voit son numéro tout de suite.
 * Les jetons sont dépensés et NON remboursés (sauf demande impossible à envoyer). Ils reviennent tous à AfriSOS.
 */
import type { ReputationLevel } from './partnerDossier';

export interface ChoicePrice { tokens: number; crossedTokens: number }
export interface PartnerChoiceSettings {
  enabled: boolean;
  normalWindowMin: number;
  urgentWindowMin: number;
  prices: { NEW: ChoicePrice; RELIABLE: ChoicePrice; EXCELLENT: ChoicePrice };
}

/** Base de calcul : 5 F le jeton. 500 F = 100, 1 000 F = 200, 1 500 F = 300 jetons (toujours arrondi au supérieur, terminé par 0 ou 5). Pas de prix « barré » par défaut. */
export const DEFAULT_CHOICE_SETTINGS: PartnerChoiceSettings = {
  enabled: false,
  normalWindowMin: 10,
  urgentWindowMin: 3,
  prices: {
    NEW: { tokens: 100, crossedTokens: 0 },
    RELIABLE: { tokens: 200, crossedTokens: 0 },
    EXCELLENT: { tokens: 300, crossedTokens: 0 },
  },
};

const clampInt = (v: any, min: number, max: number, fallback: number) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};

export function normalizeChoiceSettings(raw: any): PartnerChoiceSettings {
  const d = DEFAULT_CHOICE_SETTINGS;
  const price = (k: 'NEW' | 'RELIABLE' | 'EXCELLENT'): ChoicePrice => {
    const tokens = clampInt(raw?.prices?.[k]?.tokens, 1, 100000, d.prices[k].tokens);
    const crossed = clampInt(raw?.prices?.[k]?.crossedTokens, 0, 100000, d.prices[k].crossedTokens);
    return { tokens, crossedTokens: crossed > tokens ? crossed : 0 };
  };
  return {
    enabled: raw?.enabled === true,
    normalWindowMin: clampInt(raw?.normalWindowMin, 1, 60, d.normalWindowMin),
    urgentWindowMin: clampInt(raw?.urgentWindowMin, 1, 30, d.urgentWindowMin),
    prices: { NEW: price('NEW'), RELIABLE: price('RELIABLE'), EXCELLENT: price('EXCELLENT') },
  };
}

/** Débutant = Nouveau ; Fiable = Fiable et Très fiable ; Excellent = Excellent. */
export function choicePriceFor(level: ReputationLevel | string, s: PartnerChoiceSettings): ChoicePrice {
  if (level === 'EXCELLENT') return s.prices.EXCELLENT;
  if (level === 'RELIABLE' || level === 'VERY_RELIABLE') return s.prices.RELIABLE;
  return s.prices.NEW;
}

export const isUrgentLevel = (urgency: string | undefined | null) => urgency === 'HIGH' || urgency === 'CRITICAL';

export function choiceWindowMs(urgency: string | undefined | null, s: PartnerChoiceSettings): number {
  return (isUrgentLevel(urgency) ? s.urgentWindowMin : s.normalWindowMin) * 60 * 1000;
}

export const CHOICE_RULES_TITLE = 'Avant de choisir votre prestataire';
export const CHOICE_RULES: string[] = [
  'Choisir un prestataire est une option payante en jetons. Les jetons dépensés ne sont pas remboursés, même si le prestataire refuse ou ne répond pas : votre demande est alors envoyée à tous les prestataires proches.',
  'Le prestataire choisi est prioritaire pendant quelques minutes. Son numéro (Appeler / WhatsApp) s\'affiche tout de suite pour que vous puissiez vous coordonner.',
  'La protection AfriSOS (suivi, note, avis, aide en cas de litige) n\'existe que si le prestataire accepte votre demande dans l\'application.',
  'Tout ce qui se passe en dehors de l\'application (accord, paiement, travaux) est sous votre seule responsabilité : AfriSOS n\'intervient pas et ne rembourse rien.',
  'Un prestataire qui travaille hors application s\'expose à une suspension. Ne partagez jamais d\'argent à l\'avance.',
  'Choisissez « Urgent » ou « Critique » seulement pour une vraie urgence : un abus peut être sanctionné.',
];

export const URGENCY_NOTICE = 'Normal : le prestataire choisi a 10 min pour répondre. Urgent ou critique : 3 min, réservé aux vraies urgences. Réfléchissez avant de choisir.';

/** Secondes restantes avant la fin du délai de priorité (0 si terminé). */
export function choiceSecondsLeft(expiresAtIso: string | undefined | null, nowMs: number = Date.now()): number {
  const t = Date.parse(String(expiresAtIso || ''));
  return Number.isFinite(t) ? Math.max(0, Math.ceil((t - nowMs) / 1000)) : 0;
}

export const fmtCountdown = (sec: number) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;

export const PARTNER_RULES_TITLE = 'Règles du prestataire AfriSOS';
export const PARTNER_RULES: string[] = [
  'Les demandes arrivent en même temps à tous les prestataires proches et disponibles : le premier qui accepte dans l\'application la prend.',
  'Un client peut payer pour vous choisir. Vous êtes alors prioritaire quelques minutes ; si vous refusez ou ne répondez pas, la demande s\'ouvre à tous et le client ne récupère pas ses jetons.',
  'Le client voit votre numéro dès qu\'il vous choisit. Même si vous vous parlez au téléphone, vous devez accepter la demande dans l\'application : sans cela, pas de suivi, pas de note, pas de protection AfriSOS.',
  'Travailler avec un client AfriSOS en dehors de l\'application est interdit. AfriSOS n\'intervient pas dans ce cas (pas d\'aide en cas de litige) et peut suspendre votre compte.',
  'Un prestataire appelé qui n\'accepte pas dans l\'application voit son score de confiance baisser.',
  'Ne demandez jamais d\'argent à l\'avance. Les abonnements donnent des avantages (commission, badge « Recommandé »), jamais des clients réservés.',
];
